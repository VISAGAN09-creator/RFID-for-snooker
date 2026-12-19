export type Role = 'OWNER' | 'STAFF';

export interface Settings {
  id: number;
  club_name: string;
  club_logo_emoji: string;
  billing_mode: 'FIXED_SLOT' | 'PER_MINUTE';
  slot_minutes: number;
  slot_price_paise: number;
  per_minute_paise: number;
  min_charge_minutes: number;
  rounding_minutes: number;
  low_balance_alert_minutes: number;
  frame_fee_paise: number;
  frame_payer: 'LOSER_PAYS' | 'ALL_PLAYERS_PAY';
  winner_stays_enabled: boolean;
  receipt_footer: string;
  sound_enabled: boolean;
  theme: 'dark' | 'light';
  timezone: string;
  updated_at: string;
}

export interface LoyaltyTier {
  id: string;
  name: string;
  min_lifetime_spend_paise: number;
  perks: string;
  color: string;
  sort_order: number;
}

export interface BonusRule {
  id: string;
  min_recharge_paise: number;
  bonus_paise: number;
  active: boolean;
  label: string;
}

export interface GameType {
  id: string;
  name: string;
  pricing_mode: 'PER_MINUTE' | 'FIXED_SLOT' | 'PER_FRAME';
  rate_paise: number;
  active: boolean;
}

export type TableStatus = 'FREE' | 'PLAYING' | 'RESERVED' | 'MAINTENANCE';
export type CardStatus = 'ACTIVE' | 'BLOCKED' | 'LOST' | 'REPLACED';

export interface ClubTable {
  id: string;
  number: number;
  name: string;
  table_type: 'SNOOKER' | 'WINNER_STAYS';
  status: TableStatus;
  hourly_rate_paise: number | null;
  rate_label: string | null;
  pos_row: number;
  pos_col: number;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  birthday: string | null;
  notes: string;
  tags: string[];
  joined_at: string;
  last_visit_at: string | null;
  lifetime_spend_paise: number;
}

export interface Card {
  id: string;
  uid: string;
  status: CardStatus;
  customer_id: string | null;
  issued_at: string;
  replaced_by: string | null;
}

export interface Wallet {
  id: string;
  customer_id: string;
  balance_paise: number;
  updated_at: string;
}

export type TxnType = 'TOPUP' | 'BONUS' | 'DEBIT' | 'REFUND' | 'ADJUSTMENT' | 'TRANSFER';
export type PayMethod = 'CASH' | 'UPI' | 'WALLET' | 'BONUS' | 'SYSTEM';

export interface WalletTxn {
  id: string;
  customer_id: string;
  txn_type: TxnType;
  amount_paise: number;
  method: PayMethod;
  description: string;
  staff_name: string;
  session_id: string | null;
  idempotency_key: string | null;
  reason: string | null;
  balance_after_paise: number | null;
  created_at: string;
}

export type SessionStatus = 'ACTIVE' | 'PAUSED' | 'COMPLETED';

export interface Session {
  id: string;
  customer_id: string;
  card_id: string | null;
  table_id: string;
  game_type: string;
  status: SessionStatus;
  started_at: string;
  paused_at: string | null;
  total_paused_ms: number;
  ended_at: string | null;
  billed_minutes: number;
  charge_paise: number;
  pricing_snapshot: Record<string, unknown>;
  staff_name: string;
  notes: string;
}

export interface Frame {
  id: string;
  table_id: string;
  champion_id: string;
  challenger_id: string;
  winner_id: string;
  loser_id: string;
  loser_paid_paise: number;
  both_paid_paise: number;
  winner_streak: number;
  played_at: string;
}

export interface QueueEntry {
  id: string;
  table_id: string;
  customer_id: string;
  joined_at: string;
  status: 'WAITING' | 'PLAYING' | 'LEFT';
}

export interface Booking {
  id: string;
  table_id: string;
  customer_id: string | null;
  customer_name: string;
  starts_at: string;
  duration_minutes: number;
  status: 'CONFIRMED' | 'SEATED' | 'CANCELLED' | 'NO_SHOW';
  phone: string;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  price_paise: number;
  emoji: string;
  available: boolean;
  sort_order: number;
}

export interface ProductSale {
  id: string;
  product_id: string;
  customer_id: string | null;
  session_id: string | null;
  qty: number;
  unit_price_paise: number;
  total_paise: number;
  method: 'CASH' | 'UPI' | 'WALLET';
  staff_name: string;
  created_at: string;
}

export interface Package {
  id: string;
  name: string;
  hours: number;
  price_paise: number;
  active: boolean;
}

export interface CustomerPackage {
  id: string;
  package_id: string;
  customer_id: string;
  total_minutes: number;
  remaining_minutes: number;
  purchased_at: string;
  expires_at: string | null;
}

export interface AuditLog {
  id: string;
  actor: string;
  action: string;
  entity: string;
  entity_id: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  reason: string;
  created_at: string;
}

export interface StaffProfile {
  id: string;
  full_name: string;
  role: Role;
  pin: string;
  active: boolean;
}

/** Customer joined with wallet + card, the shape the UI mostly consumes. */
export interface CustomerFull extends Customer {
  balance_paise: number;
  card_uid: string | null;
  card_status: CardStatus | null;
  card_id: string | null;
  tier: LoyaltyTier;
}

export interface ActiveSession extends Session {
  customer?: Customer;
  table?: ClubTable;
}
