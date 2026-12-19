/*
# Fix extend_slot

The previous version of extend_slot passed the session id to apply_ledger where a customer id was
expected. This replacement looks up the session's customer and charges the slot price with
sufficient-balance enforcement. No schema changes.
*/

CREATE OR REPLACE FUNCTION extend_slot(p_session uuid, p_staff text DEFAULT '')
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_s RECORD; v_charge bigint; v_balance bigint;
BEGIN
  SELECT * INTO v_s FROM sessions WHERE id = p_session AND status IN ('ACTIVE','PAUSED') FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'SESSION_NOT_FOUND'; END IF;
  v_charge := COALESCE((v_s.pricing_snapshot->>'slot_price_paise')::bigint, 30000);
  v_balance := apply_ledger(v_s.customer_id, 'DEBIT', v_charge, 'WALLET', 'Slot extension', p_staff,
    'ext:' || p_session::text || ':' || floor(extract(epoch from now())/300)::bigint::text, NULL, p_session);
  UPDATE customers SET lifetime_spend_paise = lifetime_spend_paise + v_charge WHERE id = v_s.customer_id;
  RETURN v_balance;
END $$;
