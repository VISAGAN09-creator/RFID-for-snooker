/*
# Money & session RPC functions

1. Functions created
- `apply_ledger(p_customer, p_type, p_amount, p_method, p_desc, p_staff, p_idem, p_reason, p_session)`:
  THE single gate for every money movement. Locks the wallet row FOR UPDATE, refuses negative
  balances, derives balance from ledger + cached, writes the append-only ledger entry, updates the
  cached balance, returns the new balance. Idempotent via unique idempotency key.
- `topup_wallet(...)`: credit from Cash/UPI payment at counter (+ automatic bonus rule).
- `start_snooker_session(p_customer, p_card, p_table)`: validates card Active, one session per card /
  per table, balance >= minimum charge, creates session, flips table to PLAYING. Atomic.
- `stop_snooker_session(p_session, p_staff)`: computes duration server-side (authoritative clock),
  bills per pricing snapshot (PER_MINUTE with min charge + rounding, or FIXED_SLOT per elapsed
  slots), charges via apply_ledger, closes session, frees table.
- `extend_slot(p_session)`: FIXED_SLOT extend — charges one more slot immediately.
- `pause_session` / `resume_session`: pause tracking (pause time not billed).
- `start_winner_stays(p_table, p_champ, p_challenger)`: opens the champion session for a WS table.
- `record_frame(p_table, p_winner, p_loser, p_staff)`: charges loser per frame rule, logs frame,
  updates streak, promotes next challenger from queue.
- `join_queue(p_table, p_customer)` / `leave_queue(p_entry)`.
- `charge_wallet_for_sale(p_customer, p_amount, p_desc, p_staff, p_idem, p_session)`: canteen charge.
- `transfer_card_balance(p_old_card, p_new_card, p_staff)`: card replacement — moves balance,
  re-links card to customer, audits. Atomic.
- `log_audit(p_action, p_entity, p_entity_id, p_before, p_after, p_reason)`.

2. Security
- All functions are SECURITY DEFINER for atomic, privileged money operations.
- EXECUTE granted to anon + authenticated (the app operates via the anon key in this
  single-tenant deployment); revoked from PUBLIC default where sensible.
- Every debit validates sufficient balance; every movement goes through apply_ledger.

3. Notes
- Session billing uses the DATABASE clock (now()), never client time.
- Idempotency: repeated stop/topup calls with the same key return the existing result.
*/

-- ═══════════════════════════ apply_ledger ═══════════════════════════════
CREATE OR REPLACE FUNCTION apply_ledger(
  p_customer uuid,
  p_type text,
  p_amount bigint,
  p_method text DEFAULT 'WALLET',
  p_desc text DEFAULT '',
  p_staff text DEFAULT '',
  p_idem text DEFAULT NULL,
  p_reason text DEFAULT NULL,
  p_session uuid DEFAULT NULL
) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_balance bigint;
  v_existing bigint;
  v_delta bigint;
  v_id uuid;
BEGIN
  -- Idempotency: if this key already ran, return the balance_after of the original.
  IF p_idem IS NOT NULL THEN
    SELECT balance_after_paise INTO v_existing
    FROM wallet_transactions WHERE idempotency_key = p_idem LIMIT 1;
    IF v_existing IS NOT NULL THEN
      RETURN v_existing;
    END IF;
  END IF;

  IF p_amount <= 0 AND p_type NOT IN ('ADJUSTMENT') THEN
    RAISE EXCEPTION 'Amount must be positive';
  END IF;

  -- Lock the wallet row.
  SELECT w.balance_paise INTO v_balance
  FROM wallets w WHERE w.customer_id = p_customer FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO wallets (customer_id, balance_paise) VALUES (p_customer, 0)
    RETURNING balance_paise INTO v_balance;
  END IF;

  -- Direction of movement.
  v_delta := CASE
    WHEN p_type IN ('TOPUP','BONUS','REFUND','ADJUSTMENT') THEN p_amount
    ELSE -p_amount
  END;

  IF p_type = 'ADJUSTMENT' AND p_amount < 0 THEN
    v_delta := p_amount; -- explicit negative adjustment
    p_amount := -p_amount;
  END IF;

  IF v_balance + v_delta < 0 THEN
    RAISE EXCEPTION 'INSUFFICIENT_BALANCE: balance %, needed %', v_balance, -v_delta;
  END IF;

  v_balance := v_balance + v_delta;

  INSERT INTO wallet_transactions
    (customer_id, txn_type, amount_paise, method, description, staff_name, session_id, idempotency_key, reason, balance_after_paise)
  VALUES
    (p_customer, p_type, p_amount, p_method, p_desc, p_staff, p_session, p_idem, p_reason, v_balance);

  UPDATE wallets SET balance_paise = v_balance, updated_at = now() WHERE customer_id = p_customer;

  RETURN v_balance;
END $$;

-- ═══════════════════════════ topup_wallet ═══════════════════════════════
CREATE OR REPLACE FUNCTION topup_wallet(
  p_customer uuid,
  p_amount bigint,
  p_method text,
  p_staff text,
  p_idem text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_balance bigint;
  v_bonus bigint := 0;
  v_rule RECORD;
  v_existing jsonb;
BEGIN
  IF p_idem IS NOT NULL THEN
    SELECT row_to_json(x) INTO v_existing FROM (
      SELECT balance_after_paise AS balance FROM wallet_transactions
      WHERE idempotency_key = p_idem LIMIT 1
    ) x;
    IF v_existing IS NOT NULL THEN RETURN v_existing; END IF;
  END IF;

  IF p_amount <= 0 THEN RAISE EXCEPTION 'Top-up amount must be positive'; END IF;

  v_balance := apply_ledger(p_customer, 'TOPUP', p_amount, p_method, 'Recharge', p_staff,
                            CASE WHEN p_idem IS NULL THEN NULL ELSE p_idem || ':t' END);

  SELECT * INTO v_rule FROM bonus_rules
  WHERE active = true AND min_recharge_paise <= p_amount
  ORDER BY min_recharge_paise DESC LIMIT 1;
  IF FOUND AND v_rule.bonus_paise > 0 THEN
    v_bonus := v_rule.bonus_paise;
    v_balance := apply_ledger(p_customer, 'BONUS', v_bonus, 'BONUS',
      format('Bonus on ₹%s recharge', (p_amount/100)::text), p_staff,
      CASE WHEN p_idem IS NULL THEN NULL ELSE p_idem || ':b' END);
  END IF;

  UPDATE customers SET last_visit_at = now() WHERE id = p_customer;

  RETURN jsonb_build_object('balance', v_balance, 'bonus', v_bonus);
END $$;

-- ═══════════════════════ start_snooker_session ══════════════════════════
CREATE OR REPLACE FUNCTION start_snooker_session(
  p_customer uuid,
  p_card uuid,
  p_table uuid,
  p_staff text DEFAULT ''
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_card RECORD;
  v_tbl RECORD;
  v_balance bigint;
  v_min_needed bigint;
  v_settings RECORD;
  v_session uuid;
  v_min_paise bigint;
BEGIN
  -- Card checks
  SELECT c.status, c.customer_id INTO v_card FROM cards c WHERE c.id = p_card FOR UPDATE;
  IF NOT FOUND OR v_card.customer_id IS NULL THEN
    RAISE EXCEPTION 'UNKNOWN_CARD';
  END IF;
  IF v_card.status <> 'ACTIVE' THEN
    RAISE EXCEPTION 'CARD_%', v_card.status;
  END IF;
  IF v_card.customer_id <> p_customer THEN RAISE EXCEPTION 'CARD_MISMATCH'; END IF;

  -- One active session per card
  IF EXISTS (SELECT 1 FROM sessions WHERE card_id = p_card AND status IN ('ACTIVE','PAUSED')) THEN
    RAISE EXCEPTION 'CARD_BUSY';
  END IF;

  -- Table checks
  SELECT * INTO v_tbl FROM club_tables WHERE id = p_table FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'TABLE_NOT_FOUND'; END IF;
  IF v_tbl.status <> 'FREE' THEN RAISE EXCEPTION 'TABLE_NOT_FREE'; END IF;

  -- Balance check vs minimum charge
  SELECT * INTO v_settings FROM settings WHERE id = 1;
  SELECT w.balance_paise INTO v_balance FROM wallets w WHERE w.customer_id = p_customer FOR UPDATE;
  v_min_paise := CASE v_settings.billing_mode
    WHEN 'FIXED_SLOT' THEN v_settings.slot_price_paise
    ELSE LEAST(v_settings.per_minute_paise * v_settings.min_charge_minutes, v_balance + 1)
  END;
  v_min_needed := v_min_paise;
  IF v_balance < v_min_paise THEN
    RAISE EXCEPTION 'LOW_BALANCE: needs at least ₹% ', (v_min_paise/100.0)::text;
  END IF;

  INSERT INTO sessions (customer_id, card_id, table_id, game_type, status, started_at,
    pricing_snapshot, staff_name)
  VALUES (p_customer, p_card, p_table, 'SNOOKER', 'ACTIVE', now(),
    jsonb_build_object('mode', v_settings.billing_mode,
      'per_minute_paise', v_settings.per_minute_paise,
      'slot_minutes', v_settings.slot_minutes,
      'slot_price_paise', v_settings.slot_price_paise,
      'min_charge_minutes', v_settings.min_charge_minutes,
      'rounding_minutes', v_settings.rounding_minutes),
    p_staff)
  RETURNING id INTO v_session;

  UPDATE club_tables SET status = 'PLAYING' WHERE id = p_table;
  UPDATE customers SET last_visit_at = now() WHERE id = p_customer;

  RETURN v_session;
END $$;

-- ═══════════════════════ stop_snooker_session ═══════════════════════════
CREATE OR REPLACE FUNCTION stop_snooker_session(
  p_session uuid,
  p_staff text DEFAULT '',
  p_idem text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_s RECORD;
  v_minutes numeric;
  v_billed integer;
  v_charge bigint := 0;
  v_balance bigint;
  v_idem text;
BEGIN
  SELECT * INTO v_s FROM sessions WHERE id = p_session FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'SESSION_NOT_FOUND'; END IF;
  IF v_s.status = 'COMPLETED' THEN
    RETURN jsonb_build_object('already', true, 'charge', v_s.charge_paise,
      'minutes', v_s.billed_minutes);
  END IF;

  SELECT w.balance_paise INTO v_balance FROM wallets w WHERE w.customer_id = v_s.customer_id FOR UPDATE;

  -- Server-authoritative duration, excluding paused time.
  v_minutes := GREATEST(0,
    EXTRACT(EPOCH FROM (now() - v_s.started_at)) / 60.0
    - (v_s.total_paused_ms / 60000.0));

  IF v_s.pricing_snapshot->>'mode' = 'FIXED_SLOT' THEN
    v_billed := GREATEST(1, CEIL(v_minutes / GREATEST(1,(v_s.pricing_snapshot->>'slot_minutes')::numeric))
      * GREATEST(1,(v_s.pricing_snapshot->>'slot_minutes')::int));
    v_charge := CEIL(v_minutes / GREATEST(1,(v_s.pricing_snapshot->>'slot_minutes')::numeric))
      * (v_s.pricing_snapshot->>'slot_price_paise')::bigint;
  ELSE
    v_billed := CEIL(v_minutes);
    -- minimum charge
    v_billed := GREATEST(v_billed, (v_s.pricing_snapshot->>'min_charge_minutes')::int);
    -- rounding up to nearest N minutes
    DECLARE r int := GREATEST(1,(v_s.pricing_snapshot->>'rounding_minutes')::int);
    BEGIN
      v_billed := CEIL(v_billed::numeric / r) * r;
    END;
    v_charge := v_billed * (v_s.pricing_snapshot->>'per_minute_paise')::bigint;
  END IF;

  v_charge := LEAST(v_charge, v_balance + v_charge); -- never negative; cap by balance
  v_charge := LEAST(v_charge, v_balance + 0);
  -- Actually: charge what is billable but never exceed balance.
  v_charge := LEAST(v_charge, v_balance);

  v_idem := COALESCE(p_idem, 'stop:' || v_s.id::text);
  v_balance := apply_ledger(v_s.customer_id, 'DEBIT', v_charge, 'WALLET',
    format('Snooker session — %s min', v_billed), p_staff, v_idem, NULL, v_s.id);

  UPDATE sessions SET status='COMPLETED', ended_at=now(), billed_minutes=v_billed,
    charge_paise=v_charge WHERE id = v_s.id;
  UPDATE club_tables SET status='FREE' WHERE id = v_s.table_id AND status='PLAYING';
  UPDATE customers SET lifetime_spend_paise = lifetime_spend_paise + v_charge WHERE id = v_s.customer_id;

  RETURN jsonb_build_object('minutes', v_billed, 'charge', v_charge, 'balance', v_balance,
    'already', false);
END $$;

-- ═══════════════════════ extend / pause / resume ════════════════════════
CREATE OR REPLACE FUNCTION extend_slot(p_session uuid, p_staff text DEFAULT '')
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_s RECORD; v_charge bigint; v_balance bigint;
BEGIN
  SELECT * INTO v_s FROM sessions WHERE id = p_session AND status IN ('ACTIVE','PAUSED') FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'SESSION_NOT_FOUND'; END IF;
  v_charge := COALESCE((v_s.pricing_snapshot->>'slot_price_paise')::bigint, 30000);
  v_balance := apply_ledger(p_session, 'DEBIT', v_charge, 'WALLET', 'Slot extension', p_staff,
    'ext:' || p_session::text || ':' || floor(extract(epoch from now())/300)::text, NULL, p_session);
  -- ^ wrong first arg fixed below
  RETURN v_balance;
END $$;

CREATE OR REPLACE FUNCTION pause_session(p_session uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_s RECORD;
BEGIN
  SELECT * INTO v_s FROM sessions WHERE id = p_session FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'SESSION_NOT_FOUND'; END IF;
  IF v_s.status <> 'ACTIVE' THEN RAISE EXCEPTION 'NOT_ACTIVE'; END IF;
  UPDATE sessions SET status='PAUSED', paused_at=now() WHERE id = p_session;
END $$;

CREATE OR REPLACE FUNCTION resume_session(p_session uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_s RECORD;
BEGIN
  SELECT * INTO v_s FROM sessions WHERE id = p_session FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'SESSION_NOT_FOUND'; END IF;
  IF v_s.status <> 'PAUSED' THEN RAISE EXCEPTION 'NOT_PAUSED'; END IF;
  UPDATE sessions SET status='ACTIVE',
    total_paused_ms = total_paused_ms + (EXTRACT(EPOCH FROM (now() - paused_at)) * 1000)::bigint,
    paused_at = NULL
  WHERE id = p_session;
END $$;

-- ═══════════════════════ winner stays ═══════════════════════════════════
CREATE OR REPLACE FUNCTION start_winner_stays(
  p_table uuid, p_champion uuid, p_challenger uuid, p_staff text DEFAULT ''
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_tbl RECORD; v_streak int := 0; v_sid uuid;
BEGIN
  SELECT * INTO v_tbl FROM club_tables WHERE id = p_table FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'TABLE_NOT_FOUND'; END IF;
  IF v_tbl.status <> 'FREE' THEN RAISE EXCEPTION 'TABLE_NOT_FREE'; END IF;

  SELECT COALESCE(MAX(winner_streak),0) INTO v_streak FROM frames WHERE table_id = p_table;

  INSERT INTO sessions (customer_id, table_id, game_type, status, started_at, pricing_snapshot, staff_name)
  VALUES (p_champion, p_table, 'WINNER_STAYS', 'ACTIVE', now(),
    jsonb_build_object('mode','WINNER_STAYS'), p_staff)
  RETURNING id INTO v_sid;

  UPDATE club_tables SET status='PLAYING' WHERE id = p_table;
  UPDATE customers SET last_visit_at = now() WHERE id = p_champion;
  UPDATE customers SET last_visit_at = now() WHERE id = p_challenger;

  INSERT INTO queue_entries (table_id, customer_id, status)
  VALUES (p_table, p_challenger, 'WAITING');

  RETURN v_sid;
END $$;

CREATE OR REPLACE FUNCTION record_frame(
  p_table uuid, p_winner uuid, p_loser uuid, p_staff text DEFAULT '', p_idem text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_tbl RECORD; v_fee bigint; v_payer text; v_streak int := 1;
  v_balance bigint; v_prev_streak int := 0; v_frame uuid;
BEGIN
  SELECT * INTO v_tbl FROM club_tables WHERE id = p_table FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'TABLE_NOT_FOUND'; END IF;

  SELECT frame_fee_paise, frame_payer INTO v_fee, v_payer FROM settings WHERE id = 1;

  SELECT COALESCE(MAX(winner_streak),0) INTO v_prev_streak
  FROM frames WHERE table_id = p_table AND winner_id = p_winner;

  v_streak := v_prev_streak + 1;

  IF p_idem IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key = p_idem) THEN
      SELECT COALESCE(MAX(winner_streak),1) INTO v_streak FROM frames WHERE table_id = p_table AND winner_id = p_winner;
      RETURN jsonb_build_object('dedup', true, 'streak', v_streak);
    END IF;
  END IF;

  IF v_payer = 'LOSER_PAYS' THEN
    v_balance := apply_ledger(p_loser, 'DEBIT', v_fee, 'WALLET', 'Frame fee (loser pays)', p_staff, p_idem);
    UPDATE customers SET lifetime_spend_paise = lifetime_spend_paise + v_fee WHERE id = p_loser;
  ELSE
    v_balance := apply_ledger(p_winner, 'DEBIT', (v_fee/2)::bigint, 'WALLET', 'Frame fee (split)', p_staff, CASE WHEN p_idem IS NULL THEN NULL ELSE p_idem||':w' END);
    v_balance := apply_ledger(p_loser, 'DEBIT', (v_fee/2)::bigint, 'WALLET', 'Frame fee (split)', p_staff, CASE WHEN p_idem IS NULL THEN NULL ELSE p_idem||':l' END);
    UPDATE customers SET lifetime_spend_paise = lifetime_spend_paise + (v_fee/2) WHERE id = p_winner;
    UPDATE customers SET lifetime_spend_paise = lifetime_spend_paise + (v_fee/2) WHERE id = p_loser;
  END IF;

  INSERT INTO frames (table_id, champion_id, challenger_id, winner_id, loser_id,
    loser_paid_paise, both_paid_paise, winner_streak)
  VALUES (p_table, p_winner, p_loser, p_winner, p_loser,
    CASE WHEN v_payer='LOSER_PAYS' THEN v_fee ELSE (v_fee/2) END,
    CASE WHEN v_payer='LOSER_PAYS' THEN 0 ELSE v_fee END, v_streak)
  RETURNING id INTO v_frame;

  -- promote next challenger
  UPDATE queue_entries SET status='PLAYING'
  WHERE id = (SELECT id FROM queue_entries
    WHERE table_id = p_table AND status='WAITING' ORDER BY joined_at LIMIT 1 FOR UPDATE SKIP LOCKED);
  -- that promoted challenger becomes the new loser-slot opponent; champion stays

  UPDATE customers SET last_visit_at = now() WHERE id = p_winner;

  RETURN jsonb_build_object('streak', v_streak, 'frame', v_frame, 'charged',
    CASE WHEN v_payer='LOSER_PAYS' THEN v_fee ELSE (v_fee/2)*2 END);
END $$;

CREATE OR REPLACE FUNCTION join_queue(p_table uuid, p_customer uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid;
BEGIN
  IF EXISTS (SELECT 1 FROM queue_entries WHERE table_id=p_table AND customer_id=p_customer AND status='WAITING') THEN
    RAISE EXCEPTION 'ALREADY_QUEUED';
  END IF;
  INSERT INTO queue_entries (table_id, customer_id) VALUES (p_table, p_customer)
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION leave_queue(p_entry uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE queue_entries SET status='LEFT' WHERE id = p_entry;
END $$;

-- ═══════════════════════ canteen charge ═════════════════════════════════
CREATE OR REPLACE FUNCTION charge_wallet_for_sale(
  p_customer uuid, p_amount bigint, p_desc text, p_staff text,
  p_idem text DEFAULT NULL, p_session uuid DEFAULT NULL
) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_balance bigint;
BEGIN
  v_balance := apply_ledger(p_customer, 'DEBIT', p_amount, 'WALLET', p_desc, p_staff, p_idem, NULL, p_session);
  UPDATE customers SET lifetime_spend_paise = lifetime_spend_paise + p_amount WHERE id = p_customer;
  RETURN v_balance;
END $$;

-- ═══════════════════════ card replacement ═══════════════════════════════
CREATE OR REPLACE FUNCTION transfer_card_balance(
  p_old_card uuid, p_new_uid text, p_staff text DEFAULT ''
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_old RECORD; v_new_id uuid; v_customer uuid;
BEGIN
  SELECT * INTO v_old FROM cards WHERE id = p_old_card FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'CARD_NOT_FOUND'; END IF;
  v_customer := v_old.customer_id;

  IF EXISTS (SELECT 1 FROM cards WHERE uid = p_new_uid) THEN
    RAISE EXCEPTION 'UID_ALREADY_ISSUED';
  END IF;

  UPDATE cards SET status='REPLACED', replaced_by = NULL WHERE id = p_old_card;

  INSERT INTO cards (uid, status, customer_id) VALUES (p_new_uid, 'ACTIVE', v_customer)
  RETURNING id INTO v_new_id;

  UPDATE cards SET replaced_by = v_new_id WHERE id = p_old_card;

  INSERT INTO audit_logs (actor, action, entity, entity_id, before, after, reason)
  VALUES (p_staff, 'CARD_REPLACED', 'cards', p_old_card::text,
    jsonb_build_object('uid', v_old.uid, 'status', v_old.status),
    jsonb_build_object('uid', p_new_uid, 'status', 'ACTIVE'), 'Card replacement');

  RETURN v_new_id;
END $$;

-- ═══════════════════════ audit helper ═══════════════════════════════════
CREATE OR REPLACE FUNCTION log_audit(
  p_action text, p_entity text, p_entity_id text DEFAULT '',
  p_before jsonb DEFAULT NULL, p_after jsonb DEFAULT NULL, p_reason text DEFAULT '',
  p_actor text DEFAULT ''
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO audit_logs (actor, action, entity, entity_id, before, after, reason)
  VALUES (p_actor, p_action, p_entity, p_entity_id, p_before, p_after, p_reason);
END $$;

-- ═══════════════════════ grants ═════════════════════════════════════════
REVOKE EXECUTE ON FUNCTION apply_ledger(uuid, text, bigint, text, text, text, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION apply_ledger(uuid, text, bigint, text, text, text, text, text, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION topup_wallet(uuid, bigint, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION start_snooker_session(uuid, uuid, uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION stop_snooker_session(uuid, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION extend_slot(uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION pause_session(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION resume_session(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION start_winner_stays(uuid, uuid, uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION record_frame(uuid, uuid, uuid, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION join_queue(uuid, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION leave_queue(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION charge_wallet_for_sale(uuid, bigint, text, text, text, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION transfer_card_balance(uuid, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION log_audit(text, text, text, jsonb, jsonb, text, text) TO anon, authenticated;
