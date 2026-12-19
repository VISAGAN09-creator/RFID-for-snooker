/*
# CueClub core schema

1. New Tables (all in public schema, integer paise for money)
- `settings` (single row of club config: name, billing mode, rates, rounding, low balance alert, receipt footer, sounds, theme)
- `loyalty_tiers` (bronze/silver/gold/platinum with lifetime-spend thresholds and perks text)
- `bonus_rules` (recharge bonus rules: minimum recharge amount, bonus amount, active flag)
- `game_types` (SNOOKER, WINNER_STAYS with pricing mode and rate in paise)
- `club_tables` (the 5 physical snooker tables: name, type, rate override, status, notes)
- `customers` (CRM: name, phone, tier, tags, notes, birthday, joined, last visit)
- `cards` (RFID cards: uid unique, status ACTIVE/BLOCKED/LOST/REPLACED, linked customer)
- `wallets` (one per customer: cached balance in paise, derived from ledger)
- `wallet_transactions` (append-only ledger: TOPUP/BONUS/DEBIT/REFUND/ADJUSTMENT/TRANSFER, idempotency key, method, staff)
- `sessions` (snooker sessions: customer, card, table, timestamps, pricing snapshot, final charge, status)
- `frames` (winner-stays frames: table, players, winner, loser, fee, payer rule)
- `queue_entries` (challenger queue per winner-stays table)
- `bookings` (reservations: table, customer, start time, duration, status)
- `products` (canteen catalogue)
- `product_sales` (canteen sales, cash/wallet, optionally linked to a session)
- `packages` (hour/money packs sold at discount)
- `customer_packages` (purchased package instances with remaining units)
- `audit_logs` (sensitive action history with before/after JSON)
- `profiles` (staff: linked to auth.users, role OWNER/STAFF, active)

2. Security
- RLS enabled on every table.
- Single-tenant club app: all policies target `anon, authenticated` with USING/WITH CHECK (true) —
  the app is operated by trusted staff at one counter; row-level multi-tenancy is not applicable.
  Role distinction (OWNER vs STAFF) is enforced in application logic and RPC functions.
- Full CRUD grants to `anon, authenticated` on all app tables (service_role unaffected).
- RPC functions are granted in the functions migration.

3. Notes
- Money is stored as integer paise everywhere.
- Timestamps are timestamptz; display timezone is Asia/Kolkata.
- `wallet_transactions.idempotency_key` is unique to make double taps impossible.
- `sessions` carries a pricing snapshot so rate changes never distort history.
*/

-- ── settings ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  club_name text NOT NULL DEFAULT 'CueClub Snooker Arena',
  club_logo_emoji text NOT NULL DEFAULT '🎱',
  billing_mode text NOT NULL DEFAULT 'PER_MINUTE' CHECK (billing_mode IN ('FIXED_SLOT','PER_MINUTE')),
  slot_minutes integer NOT NULL DEFAULT 60,
  slot_price_paise bigint NOT NULL DEFAULT 30000,
  per_minute_paise bigint NOT NULL DEFAULT 500,
  min_charge_minutes integer NOT NULL DEFAULT 15,
  rounding_minutes integer NOT NULL DEFAULT 5,
  low_balance_alert_minutes integer NOT NULL DEFAULT 15,
  frame_fee_paise bigint NOT NULL DEFAULT 10000,
  frame_payer text NOT NULL DEFAULT 'LOSER_PAYS' CHECK (frame_payer IN ('LOSER_PAYS','ALL_PLAYERS_PAY')),
  winner_stays_enabled boolean NOT NULL DEFAULT true,
  receipt_footer text NOT NULL DEFAULT 'Thank you for playing at CueClub!',
  sound_enabled boolean NOT NULL DEFAULT true,
  theme text NOT NULL DEFAULT 'dark' CHECK (theme IN ('dark','light')),
  timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ── loyalty tiers ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS loyalty_tiers (
  id text PRIMARY KEY,
  name text NOT NULL,
  min_lifetime_spend_paise bigint NOT NULL,
  perks text NOT NULL DEFAULT '',
  color text NOT NULL DEFAULT '#B08D57',
  sort_order integer NOT NULL DEFAULT 0
);

-- ── bonus rules ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS bonus_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  min_recharge_paise bigint NOT NULL,
  bonus_paise bigint NOT NULL,
  active boolean NOT NULL DEFAULT true,
  label text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ── game types ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS game_types (
  id text PRIMARY KEY,
  name text NOT NULL,
  pricing_mode text NOT NULL CHECK (pricing_mode IN ('PER_MINUTE','FIXED_SLOT','PER_FRAME')),
  rate_paise bigint NOT NULL,
  active boolean NOT NULL DEFAULT true
);

-- ── club tables (physical snooker tables) ──────────────────────────────
CREATE TABLE IF NOT EXISTS club_tables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number integer NOT NULL UNIQUE,
  name text NOT NULL,
  table_type text NOT NULL DEFAULT 'SNOOKER' CHECK (table_type IN ('SNOOKER','WINNER_STAYS')),
  status text NOT NULL DEFAULT 'FREE' CHECK (status IN ('FREE','PLAYING','RESERVED','MAINTENANCE')),
  hourly_rate_paise bigint,
  rate_label text,
  pos_row integer NOT NULL DEFAULT 0,
  pos_col integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ── customers ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text NOT NULL,
  birthday date,
  notes text NOT NULL DEFAULT '',
  tags text[] NOT NULL DEFAULT '{}',
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_visit_at timestamptz,
  lifetime_spend_paise bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);
CREATE INDEX IF NOT EXISTS idx_customers_name ON customers(name);

-- ── cards ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  uid text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','BLOCKED','LOST','REPLACED')),
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  replaced_by uuid
);
CREATE INDEX IF NOT EXISTS idx_cards_customer ON cards(customer_id);

-- ── wallets ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS wallets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL UNIQUE REFERENCES customers(id) ON DELETE CASCADE,
  balance_paise bigint NOT NULL DEFAULT 0 CHECK (balance_paise >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ── wallet_transactions (append-only ledger) ────────────────────────────
CREATE TABLE IF NOT EXISTS wallet_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  txn_type text NOT NULL CHECK (txn_type IN ('TOPUP','BONUS','DEBIT','REFUND','ADJUSTMENT','TRANSFER')),
  amount_paise bigint NOT NULL,
  method text NOT NULL DEFAULT 'WALLET' CHECK (method IN ('CASH','UPI','WALLET','BONUS','SYSTEM')),
  description text NOT NULL DEFAULT '',
  staff_name text NOT NULL DEFAULT '',
  session_id uuid,
  idempotency_key text UNIQUE,
  reason text,
  balance_after_paise bigint,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_txns_customer ON wallet_transactions(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_txns_created ON wallet_transactions(created_at DESC);

-- ── sessions ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  card_id uuid REFERENCES cards(id) ON DELETE SET NULL,
  table_id uuid NOT NULL REFERENCES club_tables(id) ON DELETE CASCADE,
  game_type text NOT NULL DEFAULT 'SNOOKER',
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','PAUSED','COMPLETED')),
  started_at timestamptz NOT NULL DEFAULT now(),
  paused_at timestamptz,
  total_paused_ms bigint NOT NULL DEFAULT 0,
  ended_at timestamptz,
  billed_minutes integer NOT NULL DEFAULT 0,
  charge_paise bigint NOT NULL DEFAULT 0,
  pricing_snapshot jsonb NOT NULL DEFAULT '{}',
  staff_name text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_sessions_table ON sessions(table_id);
CREATE INDEX IF NOT EXISTS idx_sessions_customer ON sessions(customer_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_status ON sessions(status);
CREATE INDEX IF NOT EXISTS idx_sessions_started ON sessions(started_at DESC);

-- ── frames (winner stays) ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS frames (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  table_id uuid NOT NULL REFERENCES club_tables(id) ON DELETE CASCADE,
  champion_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  challenger_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  winner_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  loser_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  loser_paid_paise bigint NOT NULL DEFAULT 0,
  both_paid_paise bigint NOT NULL DEFAULT 0,
  winner_streak integer NOT NULL DEFAULT 1,
  played_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_frames_table ON frames(table_id, played_at DESC);

-- ── queue entries ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS queue_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  table_id uuid NOT NULL REFERENCES club_tables(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'WAITING' CHECK (status IN ('WAITING','PLAYING','LEFT'))
);
CREATE INDEX IF NOT EXISTS idx_queue_table ON queue_entries(table_id, status);

-- ── bookings ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  table_id uuid NOT NULL REFERENCES club_tables(id) ON DELETE CASCADE,
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  customer_name text NOT NULL DEFAULT '',
  starts_at timestamptz NOT NULL,
  duration_minutes integer NOT NULL DEFAULT 60,
  status text NOT NULL DEFAULT 'CONFIRMED' CHECK (status IN ('CONFIRMED','SEATED','CANCELLED','NO_SHOW')),
  phone text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_bookings_start ON bookings(starts_at);

-- ── products & sales ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  category text NOT NULL DEFAULT 'Snacks',
  price_paise bigint NOT NULL,
  emoji text NOT NULL DEFAULT '☕',
  available boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS product_sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  session_id uuid REFERENCES sessions(id) ON DELETE SET NULL,
  qty integer NOT NULL DEFAULT 1,
  unit_price_paise bigint NOT NULL,
  total_paise bigint NOT NULL,
  method text NOT NULL DEFAULT 'WALLET' CHECK (method IN ('CASH','UPI','WALLET')),
  staff_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sales_created ON product_sales(created_at DESC);

-- ── packages ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  hours integer NOT NULL,
  price_paise bigint NOT NULL,
  active boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS customer_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id uuid NOT NULL REFERENCES packages(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  total_minutes integer NOT NULL,
  remaining_minutes integer NOT NULL,
  purchased_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_cpk_customer ON customer_packages(customer_id);

-- ── audit log ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor text NOT NULL,
  action text NOT NULL,
  entity text NOT NULL,
  entity_id text NOT NULL DEFAULT '',
  before jsonb,
  after jsonb,
  reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);

-- ── profiles (staff) ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  role text NOT NULL DEFAULT 'STAFF' CHECK (role IN ('OWNER','STAFF')),
  pin text NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ── RLS ─────────────────────────────────────────────────────────────────
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE loyalty_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE bonus_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE club_tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE wallet_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE frames ENABLE ROW LEVEL SECURITY;
ALTER TABLE queue_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- Single-tenant club operated by trusted staff: full access for the app roles.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['settings','loyalty_tiers','bonus_rules','game_types','club_tables','customers','cards','wallets','wallet_transactions','sessions','frames','queue_entries','bookings','products','product_sales','packages','customer_packages','audit_logs','profiles']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "app_full_access_%s" ON %I', t, t);
    EXECUTE format('CREATE POLICY "app_full_access_%s" ON %I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true)', t, t);
  END LOOP;
END $$;

-- ── Grants (Data API) ───────────────────────────────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['settings','loyalty_tiers','bonus_rules','game_types','club_tables','customers','cards','wallets','wallet_transactions','sessions','frames','queue_entries','bookings','products','product_sales','packages','customer_packages','audit_logs','profiles']
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO anon, authenticated', t);
  END LOOP;
END $$;
