import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import * as api from './api';
import type {
  AuditLog, Booking, BonusRule, Card, ClubTable, CustomerFull, Frame,
  LoyaltyTier, Product, QueueEntry, Session, Settings, WalletTxn,
} from './types';

export interface ActivityItem {
  id: string;
  kind: 'TAP' | 'TOPUP' | 'SESSION_START' | 'SESSION_STOP' | 'ALERT' | 'FRAME';
  message: string;
  at: string;
}

interface ClubState {
  ready: boolean;
  error: string | null;
  settings: Settings | null;
  tiers: LoyaltyTier[];
  bonusRules: BonusRule[];
  tables: ClubTable[];
  customers: CustomerFull[];
  sessions: Session[];
  frames: Frame[];
  queue: QueueEntry[];
  ledger: WalletTxn[];
  bookings: Booking[];
  products: Product[];
  audit: AuditLog[];
  activity: ActivityItem[];
  alerts: ActivityItem[];
  refresh: () => Promise<void>;
  pushActivity: (a: ActivityItem) => void;
  refreshLedger: () => Promise<void>;
}

const ClubCtx = createContext<ClubState | null>(null);

export function useClub(): ClubState {
  const c = useContext(ClubCtx);
  if (!c) throw new Error('useClub outside provider');
  return c;
}

export function ClubProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [tiers, setTiers] = useState<LoyaltyTier[]>([]);
  const [bonusRules, setBonusRules] = useState<BonusRule[]>([]);
  const [tables, setTables] = useState<ClubTable[]>([]);
  const [customers, setCustomers] = useState<CustomerFull[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [frames, setFrames] = useState<Frame[]>([]);
  const [queue, setQueue] = useState<QueueEntry[]>([]);
  const [ledger, setLedger] = useState<WalletTxn[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [audit, setAudit] = useState<AuditLog[]>([]);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const refreshedRef = useRef(false);

  const pushActivity = useCallback((a: ActivityItem) => {
    setActivity((prev) => [a, ...prev].slice(0, 50));
  }, []);

  const refreshLedger = useCallback(async () => {
    try {
      setLedger(await api.fetchLedger(400));
    } catch { /* non-fatal */ }
  }, []);

  const refresh = useCallback(async () => {
    try {
      const [s, t, b, tables_, custs, sess, fr, q, led, bk, pr] = await Promise.all([
        api.fetchSettings(), api.fetchTiers(), api.fetchBonusRules(), api.fetchTables(),
        api.fetchCustomersFull(), api.fetchSessions(300), api.fetchFrames(), api.fetchQueue(),
        api.fetchLedger(400), api.fetchBookings(), api.fetchProducts(),
      ]);
      setSettings(s); setTiers(t); setBonusRules(b); setTables(tables_);
      setCustomers(custs); setSessions(sess); setFrames(fr); setQueue(q);
      setLedger(led); setBookings(bk); setProducts(pr);
      setError(null);
      setReady(true);
      refreshedRef.current = true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load club data');
      setReady(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const iv = setInterval(() => { void refresh(); }, 15000);
    return () => clearInterval(iv);
  }, [refresh]);

  const alerts = useMemo(() => {
    const out: ActivityItem[] = [];
    if (settings) {
      const minMs = settings.low_balance_alert_minutes * 60000;
      sessions.filter((s) => s.status === 'ACTIVE').forEach((s) => {
        const c = customers.find((x) => x.id === s.customer_id);
        if (c && c.balance_paise < minMs * (settings.per_minute_paise / 60000)) {
          out.push({ id: `low-${s.id}`, kind: 'ALERT', message: `${c.name}'s balance is low on ${tables.find((t) => t.id === s.table_id)?.name ?? 'table'}`, at: s.started_at });
        }
        if (!s.paused_at && Date.now() - new Date(s.started_at).getTime() > 3 * 3600000 && s.game_type === 'SNOOKER') {
          out.push({ id: `long-${s.id}`, kind: 'ALERT', message: `Long session: ${c?.name ?? 'player'} over 3h`, at: s.started_at });
        }
      });
    }
    return out;
  }, [sessions, customers, tables, settings]);

  const value: ClubState = {
    ready, error, settings, tiers, bonusRules, tables, customers, sessions, frames, queue,
    ledger, bookings, products, audit, activity, alerts, refresh, pushActivity, refreshLedger,
  };

  return <ClubCtx.Provider value={value}>{children}</ClubCtx.Provider>;
}

// re-export for convenience in screens
export type { Card, AuditLog };
