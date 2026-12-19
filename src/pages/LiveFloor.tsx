import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Play, Pause, Square, Plus, Flame, CalendarClock, Users, Zap,
  IndianRupee, TrendingUp, LayoutGrid, List, AlertTriangle, Info, Trophy,
} from 'lucide-react';
import {
  ResponsiveContainer, AreaChart, Area, BarChart, Bar,
  XAxis, YAxis, Tooltip,
} from 'recharts';
import { useClub } from '../lib/store';
import { useScan } from '../components/scan/ScanGateway';
import { Page, Card, Badge, Button, Empty, Avatar, CountUp, Modal } from '../components/ui';
import { formatPaise } from '../lib/money';
import { fmtClock, fmtTime, elapsedMs, hourOfDayIST, isToday, fmtDurationMin } from '../lib/time';
import { calcCharge, capCharge, perMinuteRate, type PricingConfig } from '../lib/pricing';
import * as api from '../lib/api';
import type { ClubTable, Session } from '../lib/types';

export function LiveFloor() {
  const { ready, error, settings, tables, customers, sessions, frames, queue, bookings, refresh, activity, alerts, pushActivity } = useClub();
  const [view, setView] = useState<'map' | 'list'>('map');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const iv = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(iv);
  }, []);

  const pricing: PricingConfig | null = settings ? {
    mode: settings.billing_mode,
    perMinutePaise: settings.per_minute_paise,
    slotMinutes: settings.slot_minutes,
    slotPricePaise: settings.slot_price_paise,
    minChargeMinutes: settings.min_charge_minutes,
    roundingMinutes: settings.rounding_minutes,
  } : null;

  // pulse stats
  const pulse = useMemo(() => {
    const todayLedger = sessions.filter((s) => s.status === 'COMPLETED' && s.ended_at && isToday(s.ended_at));
    const revenueToday = todayLedger.reduce((a, s) => a + s.charge_paise, 0);
    const activeTables = tables.filter((t) => t.status === 'PLAYING').length;
    const activePlayers = new Set(sessions.filter((s) => s.status !== 'COMPLETED').map((s) => s.customer_id)).size;
    const hours = Array.from({ length: 24 }, (_, h) => ({
      hour: h,
      revenue: sessions.filter((s) => s.status === 'COMPLETED' && s.ended_at && hourOfDayIST(s.ended_at) === h && isToday(s.ended_at))
        .reduce((a, s) => a + s.charge_paise, 0) / 100,
    }));
    return { revenueToday, activeTables, activePlayers, hours };
  }, [sessions, tables]);

  if (!ready) return <FloorSkeleton />;
  if (error) return <Empty title="Could not reach the club database" detail={error} />;
  if (!settings || !pricing) return null;

  const freeTables = tables.filter((t) => t.status === 'FREE');

  return (
    <Page
      title="Live Floor"
      subtitle={`${tables.length} tables · ${pulse.activeTables} in play · ₹${(settings.per_minute_paise / 100).toFixed(0)}/min`}
      actions={
        <div className="flex rounded-xl border border-night-600 bg-night-800/60 p-1">
          {(['map', 'list'] as const).map((v) => (
            <button key={v} onClick={() => setView(v)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${view === v ? 'bg-brass-500/20 text-brass-300' : 'text-night-300'}`}
            >
              {v === 'map' ? <LayoutGrid className="h-3.5 w-3.5" /> : <List className="h-3.5 w-3.5" />}
              {v === 'map' ? 'Floor Map' : 'List'}
            </button>
          ))}
        </div>
      }
    >
      {/* ── Club Pulse strip ── */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <PulseStat icon={<IndianRupee className="h-4 w-4" />} label="Revenue today" value={pulse.revenueToday / 100} money />
        <PulseStat icon={<Zap className="h-4 w-4" />} label="Active tables" value={pulse.activeTables} suffix={`/ ${tables.length}`} />
        <PulseStat icon={<Users className="h-4 w-4" />} label="Active players" value={pulse.activePlayers} />
        <Card padded={false} className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-night-300">Revenue by hour</span>
            <TrendingUp className="h-4 w-4 text-brass-400" />
          </div>
          <div className="mt-2 h-12">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={pulse.hours} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
                <Area type="monotone" dataKey="revenue" stroke="#e0b64f" strokeWidth={1.5} fill="#e0b64f" fillOpacity={0.18} />
                <Tooltip
                  contentStyle={{ background: '#10161b', border: '1px solid #33414e', borderRadius: 8, fontSize: 11 }}
                  labelFormatter={(h) => `${h}:00`}
                  formatter={(v) => [`₹${v}`, 'revenue']}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="flex flex-col gap-5 xl:flex-row">
        {/* ── Tables ── */}
        <div className="min-w-0 flex-1">
          {view === 'map' ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {tables.map((t) => (
                <TableCard key={t.id} table={t} tick={tick} pricing={pricing} />
              ))}
            </div>
          ) : (
            <Card padded={false}>
              <div className="divide-y divide-night-600/40">
                {tables.map((t) => (
                  <TableRow key={t.id} table={t} tick={tick} pricing={pricing} />
                ))}
              </div>
            </Card>
          )}
        </div>

        {/* ── Right panel: activity + alerts ── */}
        <aside className="w-full shrink-0 space-y-4 xl:w-80">
          <Card>
            <div className="mb-3 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-warning" />
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-night-100">Alerts</h3>
            </div>
            {alerts.length === 0 ? (
              <p className="text-xs text-night-300">All clear — no warnings right now.</p>
            ) : (
              <ul className="space-y-2">
                {alerts.slice(0, 5).map((a) => (
                  <li key={a.id} className="rounded-lg border border-warning/20 bg-warning/5 px-3 py-2 text-xs text-warning">
                    {a.message}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <div className="mb-3 flex items-center gap-2">
              <Info className="h-4 w-4 text-info" />
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-night-100">Recent activity</h3>
            </div>
            {activity.length === 0 ? (
              <p className="text-xs text-night-300">Taps, top-ups and session events will appear here.</p>
            ) : (
              <ul className="space-y-2.5">
                {activity.slice(0, 8).map((a) => (
                  <li key={a.id} className="flex items-start gap-2 text-xs">
                    <span className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${
                      a.kind === 'SESSION_START' ? 'bg-success' : a.kind === 'SESSION_STOP' ? 'bg-night-400' : a.kind === 'ALERT' ? 'bg-warning' : 'bg-info'}`}
                    />
                    <div>
                      <div className="text-night-100">{a.message}</div>
                      <div className="text-night-400">{fmtTime(a.at)}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <div className="mb-3 flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-brass-400" />
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-night-100">Upcoming bookings</h3>
            </div>
            {bookings.filter((b) => b.status === 'CONFIRMED').length === 0 ? (
              <p className="text-xs text-night-300">No reservations today.</p>
            ) : (
              <ul className="space-y-2">
                {bookings.filter((b) => b.status === 'CONFIRMED').slice(0, 4).map((b) => (
                  <li key={b.id} className="flex items-center justify-between text-xs">
                    <span className="text-night-100">{b.customer_name}</span>
                    <span className="text-night-400">{tables.find((t) => t.id === b.table_id)?.name} · {fmtTime(b.starts_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </aside>
      </div>
    </Page>
  );
}

// ── pulse stat ────────────────────────────────────────────────────────
function PulseStat({ icon, label, value, money = false, suffix }: {
  icon: React.ReactNode; label: string; value: number; money?: boolean; suffix?: string;
}) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-night-300">{label}</span>
        <span className="text-brass-400">{icon}</span>
      </div>
      <div className="stat-num mt-2 text-2xl text-night-100">
        {money ? <CountUp value={value} format={(n) => formatPaise(Math.round(n * 100))} /> : <CountUp value={value} format={(n) => String(n)} />}
        {suffix && <span className="ml-1 text-sm font-medium text-night-300">{suffix}</span>}
      </div>
    </Card>
  );
}

// ── table card ────────────────────────────────────────────────────────
function TableCard({ table, tick, pricing }: { table: ClubTable; tick: number; pricing: PricingConfig }) {
  const { sessions, customers, frames, queue, tables } = useClub();
  const { toast } = useScanToastless();
  const session = sessions.find((s) => s.table_id === table.id && s.status !== 'COMPLETED');
  const customer = session ? customers.find((c) => c.id === session.customer_id) : null;

  const isWS = table.table_type === 'WINNER_STAYS';
  const lastFrame = isWS ? frames.filter((f) => f.table_id === table.id).sort((a, b) => +new Date(b.played_at) - +new Date(a.played_at))[0] : null;
  const tableQueue = queue.filter((q) => q.table_id === table.id);

  if (isWS) {
    return <WinnerStaysCard table={table} tick={tick} />;
  }

  if (table.status === 'PLAYING' && session) {
    return <PlayingCard key={`${table.id}-${tick % 2}`} table={table} session={session} customer={customer} pricing={pricing} />;
  }

  if (table.status === 'RESERVED') {
    return (
      <motion.div whileHover={{ y: -3 }} className="surface felt relative overflow-hidden p-5 shadow-neon-blue">
        <StatusBadge status="RESERVED" />
        <div className="mt-8 flex flex-col items-center gap-3 pb-2">
          <SnookerSvg glow="#60a5fa" />
          <div className="font-display text-lg font-bold text-night-100">{table.name}</div>
          <Badge color="#60a5fa">Reserved</Badge>
          <p className="text-xs text-night-300">Booking details on the Bookings board</p>
        </div>
      </motion.div>
    );
  }

  if (table.status === 'MAINTENANCE') {
    return (
      <motion.div whileHover={{ y: -3 }} className="surface felt p-5 opacity-70">
        <StatusBadge status="MAINTENANCE" />
        <div className="mt-8 flex flex-col items-center gap-3 pb-2">
          <SnookerSvg glow="#4d5f70" dim />
          <div className="font-display text-lg font-bold text-night-100">{table.name}</div>
          <Badge color="#7b8fa3">Maintenance</Badge>
        </div>
      </motion.div>
    );
  }

  // FREE
  return (
    <motion.div whileHover={{ y: -3 }} className="surface felt relative overflow-hidden p-5">
      <StatusBadge status="FREE" />
      <div className="mt-8 flex flex-col items-center gap-3 pb-2">
        <SnookerSvg glow="#34d399" />
        <div className="font-display text-lg font-bold text-night-100">{table.name}</div>
        <Badge color="#34d399">Free</Badge>
        <p className="text-xs text-night-300">Tap a card to start a session</p>
      </div>
    </motion.div>
  );
}

// Small helper so TableCard can toast without prop drilling (uses context safely inside provider)
import { useToast } from '../components/Toast';
function useScanToastless() {
  return { toast: useToast().toast };
}

// ── playing card (snooker) ────────────────────────────────────────────
function PlayingCard({ table, session, customer, pricing }: {
  table: ClubTable; session: Session; customer?: import('../lib/types').CustomerFull | null; pricing: PricingConfig;
}) {
  const { settings, refresh, pushActivity } = useClub();
  const { toast } = useToast();
  const [ms, setMs] = useState(() => elapsedMs(session.started_at, session.total_paused_ms, session.paused_at));
  const staff = 'Ravi (Staff)';
  const alertMin = settings?.low_balance_alert_minutes ?? 10;

  useEffect(() => {
    const iv = setInterval(() => setMs(elapsedMs(session.started_at, session.total_paused_ms, session.paused_at)), 1000);
    return () => clearInterval(iv);
  }, [session.started_at, session.total_paused_ms, session.paused_at]);

  const mins = ms / 60000;
  const bill = calcCharge(mins, pricing);
  const rate = perMinuteRate(pricing);
  const remaining = customer ? capCharge(bill.chargePaise, customer.balance_paise) : 0;
  const walletLeft = customer ? customer.balance_paise - remaining : 0;
  const lowBalance = customer ? walletLeft < alertMin * rate : false;
  const exhausted = customer ? walletLeft <= 0 : false;
  const slotProgress = pricing.mode === 'FIXED_SLOT'
    ? (mins % pricing.slotMinutes) / pricing.slotMinutes
    : Math.min(1, mins / 120);

  const doStop = async () => {
    try {
      const res = await api.stopSession(session.id, staff);
      pushActivity({ id: `sp-${session.id}`, kind: 'SESSION_STOP', message: `${customer?.name} finished — ${formatPaise(res.charge)}`, at: new Date().toISOString() });
      toast('success', 'Session complete', `${res.minutes} min · ${formatPaise(res.charge)} · left ${formatPaise(res.balance)}`);
      await refresh();
    } catch (e) {
      toast('error', 'Could not stop', e instanceof Error ? e.message : 'error');
    }
  };
  const doPause = async () => {
    try {
      if (session.status === 'PAUSED') await api.resumeSession(session.id);
      else await api.pauseSession(session.id);
      await refresh();
    } catch { toast('error', 'Pause failed'); }
  };
  const doExtend = async () => {
    try {
      await api.extendSession(session.id, staff);
      toast('success', 'Slot extended', 'One more slot charged.');
      await refresh();
    } catch (e) {
      toast('error', 'Extend failed', 'Not enough balance for another slot.');
    }
  };

  return (
    <motion.div
      whileHover={{ y: -3 }}
      className={`surface felt relative overflow-hidden p-5 ${exhausted ? 'shadow-neon-red' : lowBalance ? 'animate-pulse-slow shadow-neon-red' : 'shadow-neon-amber'}`}
    >
      <StatusBadge status={session.status === 'PAUSED' ? 'PAUSED' : 'PLAYING'} />
      <div className="mt-6 flex items-center gap-4">
        <ProgressRing progress={slotProgress} danger={exhausted || lowBalance}>
          <span className="font-mono text-sm font-bold text-night-100">{fmtClock(ms)}</span>
        </ProgressRing>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Avatar name={customer?.name || '?'} size={28} />
            <span className="truncate font-display text-base font-bold text-night-100">{customer?.name}</span>
          </div>
          <div className="mt-1 text-xs text-night-300">
            {table.name} · {session.status === 'PAUSED' ? 'paused' : 'playing'}
          </div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 text-center">
        <div className="rounded-xl bg-night-700/50 px-3 py-2">
          <div className="text-[10px] uppercase tracking-wider text-night-400">Running bill</div>
          <motion.div key={bill.chargePaise} initial={{ scale: 1.06 }} animate={{ scale: 1 }}
            className="stat-num text-xl text-brass-400">
            {formatPaise(Math.min(bill.chargePaise, customer?.balance_paise ?? bill.chargePaise))}
          </motion.div>
        </div>
        <div className={`rounded-xl px-3 py-2 ${lowBalance ? 'bg-danger/10' : 'bg-night-700/50'}`}>
          <div className="text-[10px] uppercase tracking-wider text-night-400">Wallet after</div>
          <div className={`stat-num text-xl ${lowBalance ? 'text-danger' : 'text-night-100'}`}>
            {formatPaise(Math.max(0, walletLeft))}
          </div>
        </div>
      </div>

      {lowBalance && !exhausted && (
        <p className="mt-2 text-center text-[11px] font-semibold text-danger">Low balance — under {alertMin} min left</p>
      )}
      {exhausted && (
        <p className="mt-2 text-center text-[11px] font-bold text-danger">Balance exhausted — stop the session</p>
      )}

      <div className="mt-4 flex gap-2">
        <Button variant="ghost" size="sm" className="flex-1" onClick={doPause}>
          {session.status === 'PAUSED' ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          {session.status === 'PAUSED' ? 'Resume' : 'Pause'}
        </Button>
        {pricing.mode === 'FIXED_SLOT' && (
          <Button variant="outline" size="sm" className="flex-1" onClick={doExtend}>
            <Plus className="h-3.5 w-3.5" /> Extend
          </Button>
        )}
        <Button variant="danger" size="sm" className="flex-1" onClick={doStop}>
          <Square className="h-3.5 w-3.5" /> Stop
        </Button>
      </div>
    </motion.div>
  );
}

// ── winner stays card ─────────────────────────────────────────────────
function WinnerStaysCard({ table, tick }: { table: ClubTable; tick: number }) {
  const { frames, queue, customers, refresh, sessions } = useClub();
  const { toast } = useToast();
  const [resultOpen, setResultOpen] = useState(false);

  const tableFrames = frames.filter((f) => f.table_id === table.id)
    .sort((a, b) => +new Date(b.played_at) - +new Date(a.played_at));
  const champion = tableFrames[0] ? customers.find((c) => c.id === tableFrames[0].winner_id) : null;
  const streak = tableFrames[0]?.winner_streak ?? 0;
  const tableQueue = queue.filter((q) => q.table_id === table.id);
  const challenger = tableQueue[0] ? customers.find((c) => c.id === tableQueue[0].customer_id) : null;

  const recordResult = async (winnerId: string, loserId: string) => {
    try {
      const res = await api.recordFrame({ tableId: table.id, winnerId, loserId, staff: 'Ravi (Staff)' });
      toast('success', 'Frame recorded', `Streak: ${res.streak}. Loser charged.`);
      setResultOpen(false);
      await refresh();
    } catch (e) {
      toast('error', 'Could not record frame', e instanceof Error ? e.message : 'error');
    }
  };

  return (
    <motion.div whileHover={{ y: -3 }} className="surface felt relative overflow-hidden p-5 shadow-neon-amber">
      <StatusBadge status="PLAYING" ws />
      <div className="mt-6 flex items-center gap-4">
        <SnookerSvg glow="#fbbf24" />
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-brass-500">Champion</div>
          <div className="flex items-center gap-2">
            <Avatar name={champion?.name || '?'} size={32} />
            <span className="font-display text-lg font-bold text-night-100">{champion?.name || '—'}</span>
          </div>
          {streak > 0 && (
            <div className="mt-1 flex items-center gap-1 text-xs font-bold text-warning">
              <Flame className="h-3.5 w-3.5" /> {streak}-frame streak
            </div>
          )}
        </div>
      </div>

      <div className="mt-4 rounded-xl bg-night-700/50 px-3 py-2.5">
        <div className="text-[10px] uppercase tracking-wider text-night-400">Challenger queue</div>
        {tableQueue.length === 0 ? (
          <div className="mt-1 text-xs text-night-300">Empty — add players from the Winner Stays board</div>
        ) : (
          <div className="mt-1 flex flex-wrap gap-1.5">
            {tableQueue.map((q, i) => {
              const c = customers.find((x) => x.id === q.customer_id);
              return (
                <span key={q.id} className="flex items-center gap-1 rounded-full bg-night-600/60 px-2 py-0.5 text-[11px] text-night-100">
                  {i + 1}. {c?.name}
                </span>
              );
            })}
          </div>
        )}
      </div>

      <Button variant="primary" className="mt-4 w-full" onClick={() => setResultOpen(true)}>
        <Trophy className="h-4 w-4" /> Record Frame
      </Button>

      {resultOpen && challenger && champion && (
        <Modal open onClose={() => setResultOpen(false)} title="Frame result">
          <p className="mb-4 text-sm text-night-300">Who won this frame on {table.name}?</p>
          <div className="grid grid-cols-2 gap-3">
            <Button variant="success" size="lg" onClick={() => recordResult(champion.id, challenger.id)}>{champion.name}</Button>
            <Button variant="success" size="lg" onClick={() => recordResult(challenger.id, champion.id)}>{challenger.name}</Button>
          </div>
          <p className="mt-3 text-center text-xs text-night-400">Loser pays the frame fee</p>
        </Modal>
      )}
      {resultOpen && !challenger && (
        <Modal open onClose={() => setResultOpen(false)} title="Frame result">
          <p className="text-sm text-night-300">No challenger in the queue. Add players from the Winner Stays board first.</p>
        </Modal>
      )}
    </motion.div>
  );
}

// ── list row ──────────────────────────────────────────────────────────
function TableRow({ table, tick, pricing }: { table: ClubTable; tick: number; pricing: PricingConfig }) {
  const { sessions, customers } = useClub();
  const session = sessions.find((s) => s.table_id === table.id && s.status !== 'COMPLETED');
  const customer = session ? customers.find((c) => c.id === session.customer_id) : null;

  return (
    <div className="flex items-center gap-4 px-5 py-4">
      <SnookerSvg
        glow={table.status === 'PLAYING' ? '#fbbf24' : table.status === 'RESERVED' ? '#60a5fa' : table.status === 'MAINTENANCE' ? '#4d5f70' : '#34d399'}
        small
      />
      <div className="min-w-0 flex-1">
        <div className="font-display text-base font-bold text-night-100">{table.name}</div>
        <div className="text-xs text-night-300">
          {session && customer ? `${customer.name} · ${fmtDurationMin(elapsedMs(session.started_at, session.total_paused_ms, session.paused_at) / 60000)}` : table.status}
        </div>
      </div>
      {session && customer && (
        <div className="text-right">
          <div className="stat-num text-brass-400">
            {formatPaise(Math.min(calcCharge(elapsedMs(session.started_at, session.total_paused_ms, session.paused_at) / 60000, pricing).chargePaise, customer.balance_paise))}
          </div>
          <div className="text-[10px] text-night-400">{session.status === 'PAUSED' ? 'paused' : 'running'}</div>
        </div>
      )}
      <StatusBadge status={table.status} />
    </div>
  );
}

// ── shared bits ───────────────────────────────────────────────────────
export function SnookerSvg({ glow, small = false, dim = false }: { glow: string; small?: boolean; dim?: boolean }) {
  const w = small ? 44 : 120;
  const h = small ? 24 : 68;
  return (
    <svg width={w} height={h} viewBox="0 0 120 68" className={dim ? 'opacity-50' : ''}>
      <defs>
        <radialGradient id={`felt-${glow.replace('#', '')}`} cx="50%" cy="45%">
          <stop offset="0%" stopColor="#2f5a45" />
          <stop offset="100%" stopColor="#1a3527" />
        </radialGradient>
        <filter id={`glow-${glow.replace('#', '')}`} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <rect x="2" y="2" width="116" height="64" rx="7" fill="#0a0f0d" />
      <rect x="5" y="5" width="110" height="58" rx="5" fill={`url(#felt-${glow.replace('#', '')})`}
        stroke={glow} strokeWidth="1.2" filter={`url(#glow-${glow.replace('#', '')})`} />
      {/* pockets */}
      {[[5, 5], [60, 3], [115, 5], [5, 63], [60, 65], [115, 63]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="2.6" fill="#07090b" stroke="#8a6d2f" strokeWidth="0.8" />
      ))}
      {/* baulk line + D */}
      <line x1="30" y1="5" x2="30" y2="63" stroke="#c2dbce" strokeWidth="0.7" opacity="0.5" />
      <path d="M 30 22 A 13 13 0 0 1 30 46" fill="none" stroke="#c2dbce" strokeWidth="0.7" opacity="0.5" />
      {/* spots + balls */}
      <circle cx="90" cy="34" r="2.4" fill="#e0b64f" />
      <circle cx="60" cy="34" r="2.4" fill="#dce8ef" />
      <circle cx="45" cy="30" r="2.2" fill="#f87171" />
      <circle cx="45" cy="38" r="2.2" fill="#f87171" />
    </svg>
  );
}

function StatusBadge({ status, ws = false }: { status: string; ws?: boolean }) {
  const map: Record<string, { color: string; label: string }> = {
    FREE: { color: '#34d399', label: 'Free' },
    PLAYING: { color: '#fbbf24', label: 'Playing' },
    PAUSED: { color: '#fbbf24', label: 'Paused' },
    RESERVED: { color: '#60a5fa', label: 'Reserved' },
    MAINTENANCE: { color: '#7b8fa3', label: 'Maintenance' },
  };
  const s = map[status] || { color: '#7b8fa3', label: status };
  return (
    <div className="absolute left-4 top-4">
      <Badge color={s.color}>{ws ? 'Winner Stays' : s.label}</Badge>
    </div>
  );
}

function ProgressRing({ progress, danger, children }: {
  progress: number; danger?: boolean; children: React.ReactNode;
}) {
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-16 w-16">
      <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64">
        <circle cx="32" cy="32" r={r} fill="none" stroke="#232e38" strokeWidth="4" />
        <circle
          cx="32" cy="32" r={r} fill="none"
          stroke={danger ? '#f87171' : '#e0b64f'}
          strokeWidth="4" strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(1, progress))}
          style={{ transition: 'stroke-dashoffset 1s linear' }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}

function FloorSkeleton() {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-20 animate-pulse rounded-2xl bg-night-700/40" />)}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-64 animate-pulse rounded-2xl bg-night-700/40" />)}
      </div>
    </div>
  );
}
