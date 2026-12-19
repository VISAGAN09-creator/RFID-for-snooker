/*
# Seed part 3: 60 days of sessions + top-ups, bookings, live floor state
Live state: T1 Arjun playing (47 min), T2 Suresh playing (82 min), T3 reserved,
T4 winner-stays live (Vikram 3-streak, queue of 2), T5 free.
*/

DO $$
DECLARE
  d int; n int; i int; h int; m int; chg int; meth text; c uuid; st timestamptz;
  custs uuid[] := ARRAY[
    '11111111-1111-1111-1111-111111111101','11111111-1111-1111-1111-111111111102',
    '11111111-1111-1111-1111-111111111103','11111111-1111-1111-1111-111111111104',
    '11111111-1111-1111-1111-111111111105','11111111-1111-1111-1111-111111111106',
    '11111111-1111-1111-1111-111111111107','11111111-1111-1111-1111-111111111108',
    '11111111-1111-1111-1111-111111111109','11111111-1111-1111-1111-111111111110',
    '11111111-1111-1111-1111-111111111113','11111111-1111-1111-1111-111111111114',
    '11111111-1111-1111-1111-111111111116','11111111-1111-1111-1111-111111111117',
    '11111111-1111-1111-1111-111111111118','11111111-1111-1111-1111-111111111120'];
  tbls uuid[]; done boolean;
BEGIN
  SELECT ARRAY(SELECT id FROM club_tables ORDER BY number) INTO tbls;

  FOR d IN 1..60 LOOP
    n := 1 + ((d * 7) % 3);
    FOR i IN 0..(n - 1) LOOP
      c := custs[1 + ((d * 13 + i * 5) % 16)];
      h := 10 + ((d * 5 + i * 3) % 13);
      m := (d * 11 + i * 17) % 60;
      st := date_trunc('day', now()) - make_interval(days => d) + make_interval(hours => h, mins => m);
      IF st > now() THEN
        st := now() - make_interval(hours => 2);
      END IF;
      chg := 5000 + ((d * 31 + i * 23) % 55) * 500;
      INSERT INTO wallet_transactions (customer_id, txn_type, amount_paise, method, description, staff_name, created_at)
      VALUES (c, 'DEBIT', chg, 'WALLET', 'Snooker session', 'Ravi (Staff)', st);
      INSERT INTO sessions (customer_id, table_id, game_type, status, started_at, ended_at,
        billed_minutes, charge_paise, pricing_snapshot, staff_name)
      VALUES (c, tbls[1 + ((d + i) % 5)], 'SNOOKER', 'COMPLETED', st,
        st + make_interval(mins => chg / 500), chg / 500, chg,
        '{"mode":"PER_MINUTE","per_minute_paise":500,"min_charge_minutes":15,"rounding_minutes":5}',
        'Ravi (Staff)');
    END LOOP;
    IF d % 2 = 0 THEN
      c := custs[1 + ((d * 3) % 16)];
      meth := CASE WHEN d % 3 = 0 THEN 'UPI' ELSE 'CASH' END;
      INSERT INTO wallet_transactions (customer_id, txn_type, amount_paise, method, description, staff_name, created_at)
      VALUES (c, 'TOPUP', 50000 + (d % 5) * 50000, meth, 'Recharge', 'Ravi (Staff)',
        date_trunc('day', now()) - make_interval(days => d) + make_interval(hours => 18, mins => (d * 7) % 60));
    END IF;
  END LOOP;

  done := true;
END $$;

-- Bookings for today and tomorrow
INSERT INTO bookings (table_id, customer_id, customer_name, starts_at, duration_minutes, status, phone)
SELECT t.id, c.id, c.name,
  date_trunc('day', now()) + make_interval(hours => 19 + b.i),
  60 + b.i * 30, 'CONFIRMED', c.phone
FROM club_tables t
CROSS JOIN (SELECT 0 AS i UNION SELECT 1) b
JOIN customers c ON c.id = (SELECT id FROM customers ORDER BY lifetime_spend_paise DESC OFFSET b.i LIMIT 1)
WHERE t.number IN (3, 5);

-- ── Live floor state ──────────────────────────────────────────────────
UPDATE club_tables SET status='PLAYING' WHERE number=1;
INSERT INTO sessions (customer_id, card_id, table_id, game_type, status, started_at, pricing_snapshot, staff_name)
SELECT c.id, ca.id, t.id, 'SNOOKER', 'ACTIVE', now() - make_interval(mins => 47),
  '{"mode":"PER_MINUTE","per_minute_paise":500,"min_charge_minutes":15,"rounding_minutes":5}',
  'Ravi (Staff)'
FROM customers c, cards ca, club_tables t
WHERE c.name='Arjun Mehta' AND ca.uid='CUE-7F3A-92B1' AND t.number=1;

UPDATE club_tables SET status='PLAYING' WHERE number=2;
INSERT INTO sessions (customer_id, card_id, table_id, game_type, status, started_at, pricing_snapshot, staff_name)
SELECT c.id, ca.id, t.id, 'SNOOKER', 'ACTIVE', now() - make_interval(mins => 82),
  '{"mode":"PER_MINUTE","per_minute_paise":500,"min_charge_minutes":15,"rounding_minutes":5}',
  'Ravi (Staff)'
FROM customers c, cards ca, club_tables t
WHERE c.name='Suresh Iyer' AND ca.uid='CUE-2F6D-A883' AND t.number=2;

UPDATE club_tables SET status='RESERVED' WHERE number=3;

UPDATE club_tables SET status='PLAYING' WHERE number=4;
INSERT INTO sessions (customer_id, table_id, game_type, status, started_at, pricing_snapshot, staff_name)
SELECT c.id, t.id, 'WINNER_STAYS', 'ACTIVE', now() - make_interval(mins => 95),
  '{"mode":"WINNER_STAYS"}', 'Ravi (Staff)'
FROM customers c, club_tables t
WHERE c.name='Vikram Singh' AND t.number=4;

INSERT INTO frames (table_id, champion_id, challenger_id, winner_id, loser_id, loser_paid_paise, winner_streak, played_at)
SELECT t.id, w.id, l.id, w.id, l.id, 10000, 1, now() - make_interval(mins => 85)
FROM club_tables t, customers w, customers l
WHERE t.number=4 AND w.name='Vikram Singh' AND l.name='Rahul Verma';

INSERT INTO frames (table_id, champion_id, challenger_id, winner_id, loser_id, loser_paid_paise, winner_streak, played_at)
SELECT t.id, w.id, l.id, w.id, l.id, 10000, 2, now() - make_interval(mins => 60)
FROM club_tables t, customers w, customers l
WHERE t.number=4 AND w.name='Vikram Singh' AND l.name='Karan Malhotra';

INSERT INTO frames (table_id, champion_id, challenger_id, winner_id, loser_id, loser_paid_paise, winner_streak, played_at)
SELECT t.id, w.id, l.id, w.id, l.id, 10000, 3, now() - make_interval(mins => 25)
FROM club_tables t, customers w, customers l
WHERE t.number=4 AND w.name='Vikram Singh' AND l.name='Ananya Reddy';

INSERT INTO queue_entries (table_id, customer_id, joined_at)
SELECT t.id, c.id, now() - make_interval(mins => 40)
FROM club_tables t, customers c
WHERE t.number=4 AND c.name='Priya Nair';

INSERT INTO queue_entries (table_id, customer_id, joined_at)
SELECT t.id, c.id, now() - make_interval(mins => 12)
FROM club_tables t, customers c
WHERE t.number=4 AND c.name='Farhan Sheikh';
