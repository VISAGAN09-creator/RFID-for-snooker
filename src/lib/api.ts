import { supabase } from './supabase';
import type {
  AuditLog, Booking, BonusRule, Card, ClubTable, Customer, CustomerFull,
  Frame, LoyaltyTier, Package, Product, ProductSale, QueueEntry, Session,
  Settings, StaffProfile, WalletTxn,
} from './types';
import { DEFAULT_PRICING, type PricingConfig } from './pricing';

// ── settings ─────────────────────────────────────────────────────────
export async function fetchSettings(): Promise<Settings> {
  const { data, error } = await supabase.from('settings').select('*').eq('id', 1).maybeSingle();
  if (error) throw error;
  return data as Settings;
}

export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  const { error } = await supabase.from('settings').update(patch).eq('id', 1);
  if (error) throw error;
}

// ── reference data ───────────────────────────────────────────────────
export async function fetchTiers(): Promise<LoyaltyTier[]> {
  const { data, error } = await supabase.from('loyalty_tiers').select('*').order('sort_order');
  if (error) throw error;
  return data as LoyaltyTier[];
}

export async function fetchBonusRules(): Promise<BonusRule[]> {
  const { data, error } = await supabase.from('bonus_rules').select('*').order('min_recharge_paise', { ascending: false });
  if (error) throw error;
  return data as BonusRule[];
}

export async function fetchTables(): Promise<ClubTable[]> {
  const { data, error } = await supabase.from('club_tables').select('*').order('number');
  if (error) throw error;
  return data as ClubTable[];
}

export async function fetchProducts(): Promise<Product[]> {
  const { data, error } = await supabase.from('products').select('*').order('sort_order');
  if (error) throw error;
  return data as Product[];
}

export async function fetchPackages(): Promise<Package[]> {
  const { data, error } = await supabase.from('packages').select('*');
  if (error) throw error;
  return data as Package[];
}

// ── customers (joined with wallet + card) ────────────────────────────
export interface CustomerRow {
  customers: ReturnType<() => Customer> & Customer;
  wallets: { balance_paise: number } | null;
  cards: { id: string; uid: string; status: Card['status'] } | null;
}

export async function fetchCustomersFull(): Promise<CustomerFull[]> {
  const [{ data, error }, tiers] = await Promise.all([
    supabase
      .from('customers')
      .select('*, wallets(balance_paise), cards(id, uid, status)')
      .order('name'),
    fetchTiers(),
  ]);
  if (error) throw error;
  const rows = (data as unknown as (Customer & {
    wallets: { balance_paise: number }[] | null;
    cards: { id: string; uid: string; status: Card['status'] }[] | null;
  })[]) || [];

  return rows.map((r) => {
    const tier = [...tiers].reverse().find((t) => r.lifetime_spend_paise >= t.min_lifetime_spend_paise) || tiers[0];
    return {
      ...r,
      balance_paise: r.wallets?.[0]?.balance_paise ?? 0,
      card_id: r.cards?.[0]?.id ?? null,
      card_uid: r.cards?.[0]?.uid ?? null,
      card_status: r.cards?.[0]?.status ?? null,
      tier,
    } as CustomerFull;
  });
}

export async function createCustomer(payload: {
  name: string; phone: string; birthday?: string | null; notes?: string;
}): Promise<Customer> {
  const { data, error } = await supabase.from('customers').insert(payload).select().maybeSingle();
  if (error) throw error;
  return data as Customer;
}

export async function updateCustomer(id: string, patch: Partial<Customer>): Promise<void> {
  const { error } = await supabase.from('customers').update(patch).eq('id', id);
  if (error) throw error;
}

// ── cards ────────────────────────────────────────────────────────────
export async function fetchCards(): Promise<(Card & { customer_name?: string | null })[]> {
  const { data, error } = await supabase
    .from('cards')
    .select('*, customers(name)')
    .order('issued_at', { ascending: false });
  if (error) throw error;
  return ((data as unknown as (Card & { customers?: { name: string } | null })[]) || []).map((c) => ({
    ...c,
    customer_name: c.customers?.name ?? null,
  }));
}

export async function issueCard(uid: string, customerId: string | null): Promise<Card> {
  const { data, error } = await supabase.from('cards').insert({ uid, customer_id: customerId }).select().maybeSingle();
  if (error) throw error;
  return data as Card;
}

export async function setCardStatus(id: string, status: Card['status']): Promise<void> {
  const { error } = await supabase.from('cards').update({ status }).eq('id', id);
  if (error) throw error;
}

export async function replaceCard(oldCardId: string, newUid: string, staff: string): Promise<string> {
  const { data, error } = await supabase.rpc('transfer_card_balance', {
    p_old_card: oldCardId, p_new_uid: newUid, p_staff: staff,
  });
  if (error) throw error;
  return data as string;
}

/** Link a card UID to an existing customer (used for unknown-card registration). */
export async function linkCardToCustomer(cardId: string, customerId: string): Promise<void> {
  const { error } = await supabase.from('cards').update({ customer_id: customerId }).eq('id', cardId);
  if (error) throw error;
}

// ── ledger ───────────────────────────────────────────────────────────
export async function fetchLedger(limit = 500): Promise<WalletTxn[]> {
  const { data, error } = await supabase
    .from('wallet_transactions')
    .select('*, customers(name)')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return ((data as unknown as (WalletTxn & { customers?: { name: string } | null })[]) || []).map((t) => ({
    ...t,
    // keep shape: customer name accessible via joined field
    ...(t.customers ? { description: t.description } : {}),
  }));
}

export async function fetchCustomerLedger(customerId: string, limit = 100): Promise<WalletTxn[]> {
  const { data, error } = await supabase
    .from('wallet_transactions')
    .select('*')
    .eq('customer_id', customerId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data as WalletTxn[];
}

export async function topup(args: {
  customerId: string; amountPaise: number; method: 'CASH' | 'UPI'; staff: string;
}): Promise<{ balance: number; bonus: number }> {
  const idem = `topup:${args.customerId}:${Date.now()}`;
  const { data, error } = await supabase.rpc('topup_wallet', {
    p_customer: args.customerId,
    p_amount: args.amountPaise,
    p_method: args.method,
    p_staff: args.staff,
    p_idem: idem,
  });
  if (error) throw error;
  return data as { balance: number; bonus: number };
}

export async function refund(args: {
  customerId: string; amountPaise: number; reason: string; staff: string;
}): Promise<void> {
  const { error } = await supabase.rpc('apply_ledger', {
    p_customer: args.customerId,
    p_type: 'REFUND',
    p_amount: args.amountPaise,
    p_method: 'CASH',
    p_desc: 'Refund',
    p_staff: args.staff,
    p_idem: `refund:${Date.now()}`,
    p_reason: args.reason,
    p_session: null,
  });
  if (error) throw error;
}

export async function adjust(args: {
  customerId: string; amountPaise: number; reason: string; staff: string;
}): Promise<void> {
  const { error } = await supabase.rpc('apply_ledger', {
    p_customer: args.customerId,
    p_type: 'ADJUSTMENT',
    p_amount: args.amountPaise,
    p_method: 'SYSTEM',
    p_desc: 'Manual adjustment',
    p_staff: args.staff,
    p_idem: `adj:${Date.now()}`,
    p_reason: args.reason,
    p_session: null,
  });
  if (error) throw error;
}

// ── sessions ─────────────────────────────────────────────────────────
export async function fetchSessions(limit = 300): Promise<Session[]> {
  const { data, error } = await supabase
    .from('sessions')
    .select('*, customers(name), club_tables(name, number)')
    .order('started_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data as unknown as Session[];
}

export async function fetchActiveSessions(): Promise<Session[]> {
  const { data, error } = await supabase
    .from('sessions')
    .select('*')
    .in('status', ['ACTIVE', 'PAUSED']);
  if (error) throw error;
  return data as Session[];
}

export async function startSession(args: {
  customerId: string; cardId: string; tableId: string; staff: string;
}): Promise<string> {
  const { data, error } = await supabase.rpc('start_snooker_session', {
    p_customer: args.customerId,
    p_card: args.cardId,
    p_table: args.tableId,
    p_staff: args.staff,
  });
  if (error) throw error;
  return data as string;
}

export async function stopSession(sessionId: string, staff: string): Promise<{
  minutes: number; charge: number; balance: number;
}> {
  const { data, error } = await supabase.rpc('stop_snooker_session', {
    p_session: sessionId, p_staff: staff, p_idem: null,
  });
  if (error) throw error;
  return data as { minutes: number; charge: number; balance: number };
}

export async function extendSession(sessionId: string, staff: string): Promise<number> {
  const { data, error } = await supabase.rpc('extend_slot', { p_session: sessionId, p_staff: staff });
  if (error) throw error;
  return data as number;
}

export async function pauseSession(sessionId: string): Promise<void> {
  const { error } = await supabase.rpc('pause_session', { p_session: sessionId });
  if (error) throw error;
}

export async function resumeSession(sessionId: string): Promise<void> {
  const { error } = await supabase.rpc('resume_session', { p_session: sessionId });
  if (error) throw error;
}

// ── winner stays ─────────────────────────────────────────────────────
export async function fetchFrames(tableId?: string): Promise<Frame[]> {
  let q = supabase.from('frames').select('*').order('played_at', { ascending: false }).limit(200);
  if (tableId) q = q.eq('table_id', tableId);
  const { data, error } = await q;
  if (error) throw error;
  return data as Frame[];
}

export async function fetchQueue(tableId?: string): Promise<QueueEntry[]> {
  let q = supabase.from('queue_entries').select('*').order('joined_at');
  if (tableId) q = q.eq('table_id', tableId);
  const { data, error } = await q;
  if (error) throw error;
  return (data as QueueEntry[]).filter((e) => e.status === 'WAITING');
}

export async function startWinnerStays(args: {
  tableId: string; championId: string; challengerId: string; staff: string;
}): Promise<string> {
  const { data, error } = await supabase.rpc('start_winner_stays', {
    p_table: args.tableId, p_champion: args.championId,
    p_challenger: args.challengerId, p_staff: args.staff,
  });
  if (error) throw error;
  return data as string;
}

export async function recordFrame(args: {
  tableId: string; winnerId: string; loserId: string; staff: string;
}): Promise<{ streak: number }> {
  const { data, error } = await supabase.rpc('record_frame', {
    p_table: args.tableId, p_winner: args.winnerId, p_loser: args.loserId,
    p_staff: args.staff, p_idem: `frame:${Date.now()}`,
  });
  if (error) throw error;
  return data as { streak: number };
}

export async function joinQueue(tableId: string, customerId: string): Promise<string> {
  const { data, error } = await supabase.rpc('join_queue', { p_table: tableId, p_customer: customerId });
  if (error) throw error;
  return data as string;
}

export async function leaveQueue(entryId: string): Promise<void> {
  const { error } = await supabase.rpc('leave_queue', { p_entry: entryId });
  if (error) throw error;
}

// ── canteen ──────────────────────────────────────────────────────────
export async function recordSale(args: {
  productId: string; customerId: string | null; sessionId: string | null;
  qty: number; unitPricePaise: number; method: 'CASH' | 'UPI' | 'WALLET'; staff: string;
}): Promise<void> {
  const total = args.qty * args.unitPricePaise;
  const { error: saleError } = await supabase.from('product_sales').insert({
    product_id: args.productId,
    customer_id: args.customerId,
    session_id: args.sessionId,
    qty: args.qty,
    unit_price_paise: args.unitPricePaise,
    total_paise: total,
    method: args.method,
    staff_name: args.staff,
  });
  if (saleError) throw saleError;

  if (args.method === 'WALLET' && args.customerId) {
    const { error } = await supabase.rpc('charge_wallet_for_sale', {
      p_customer: args.customerId,
      p_amount: total,
      p_desc: 'Canteen',
      p_staff: args.staff,
      p_idem: `sale:${Date.now()}`,
      p_session: args.sessionId,
    });
    if (error) throw error;
  }
}

export async function fetchSales(limit = 200): Promise<ProductSale[]> {
  const { data, error } = await supabase
    .from('product_sales')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data as ProductSale[];
}

// ── bookings ─────────────────────────────────────────────────────────
export async function fetchBookings(): Promise<Booking[]> {
  const { data, error } = await supabase.from('bookings').select('*').order('starts_at');
  if (error) throw error;
  return data as Booking[];
}

export async function createBooking(b: Partial<Booking>): Promise<void> {
  const { error } = await supabase.from('bookings').insert(b);
  if (error) throw error;
}

export async function setBookingStatus(id: string, status: Booking['status']): Promise<void> {
  const { error } = await supabase.from('bookings').update({ status }).eq('id', id);
  if (error) throw error;
}

// ── audit ────────────────────────────────────────────────────────────
export async function fetchAudit(limit = 200): Promise<AuditLog[]> {
  const { data, error } = await supabase
    .from('audit_logs').select('*').order('created_at', { ascending: false }).limit(limit);
  if (error) throw error;
  return data as AuditLog[];
}

export async function addAudit(a: {
  actor: string; action: string; entity: string; entity_id?: string;
  before?: Record<string, unknown> | null; after?: Record<string, unknown> | null; reason?: string;
}): Promise<void> {
  const { error } = await supabase.rpc('log_audit', {
    p_action: a.action, p_entity: a.entity, p_entity_id: a.entity_id ?? '',
    p_before: a.before ?? null, p_after: a.after ?? null, p_reason: a.reason ?? '', p_actor: a.actor,
  });
  if (error) throw error;
}

// ── staff ────────────────────────────────────────────────────────────
export async function fetchStaff(): Promise<StaffProfile[]> {
  const { data, error } = await supabase.from('profiles').select('*').order('created_at');
  if (error) throw error;
  return data as StaffProfile[];
}

// ── pricing config helper ────────────────────────────────────────────
export function pricingFromSettings(s: Settings): PricingConfig {
  return {
    mode: s.billing_mode,
    perMinutePaise: s.per_minute_paise,
    slotMinutes: s.slot_minutes,
    slotPricePaise: s.slot_price_paise,
    minChargeMinutes: s.min_charge_minutes,
    roundingMinutes: s.rounding_minutes,
  };
}

export { DEFAULT_PRICING };
