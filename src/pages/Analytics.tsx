import { useMemo, useState } from 'react';
import {
  BarChart3, Download, IndianRupee, Clock, Users, Wallet, TrendingUp,
} from 'lucide-react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
  AreaChart, Area,
} from 'recharts';
import { Page, Card, Button, Empty } from '../components/ui';
import { useClub } from '../lib/store';
import { useToast } from '../components/Toast';
import { formatPaise } from '../lib/money';
import { fmtDurationMin, hourOfDayIST, isToday } from '../lib/time';
import { toCsv, downloadCsv } from '../lib/csv';
import { BRAND } from '../lib/brand';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function Analytics() {
  const { sessions, customers, ledger, products, ready, tables } = useClub();
  const { toast } = useToast();
  const [range, setRange] = useState<7 | 30 | 60>(30);

  const data = useMemo(() => {
    const cutoff = Date.now() - range * 86400000;
    const done = sessions.filter((s) => s.status === 'COMPLETED' && s.ended_at && +new Date(s.ended_at) >= cutoff);

    // revenue by day
    const byDay = new Map<string, number>();
    done.forEach((s) => {
      const key = new Date(s.ended_at!).toLocaleDateString('en-CA');
      byDay.set(key, (byDay.get(key) || 0) + s.charge_paise);
    });
    const revenueByDay = [...byDay.entries()].sort()
      .map(([d, v]) => ({ day: d.slice(5), rupees: v / 100 }));

    // heatmap day × hour
    const heat: number[][] = Array.from({ length: 7 }, () => new Array(24).fill(0));
    done.forEach((s) => {
      const d = new Date(s.started_at);
      heat[d.getDay()][hourOfDayIST(s.started_at)] += s.charge_paise / 100;
    });

    // table utilisation
    const tableUse = tables.map((t) => {
      const tSessions = done.filter((s) => s.table_id === t.id);
      const mins = tSessions.reduce((a, s) => a + s.billed_minutes, 0);
      return { name: t.name, hours: Math.round(mins / 60 * 10) / 10, sessions: tSessions.length };
    }).sort((a, b) => b.hours - a.hours);

    // top customers
    const top = [...customers].sort((a, b) => b.lifetime_spend_paise - a.lifetime_spend_paise).slice(0, 8);

    // new vs returning in range
    const newCount = customers.filter((c) => +new Date(c.joined_at) >= cutoff).length;

    // top-up vs usage
    const led = ledger.filter((l) => +new Date(l.created_at) >= cutoff);
    const topups = led.filter((l) => l.txn_type === 'TOPUP').reduce((a, l) => a + l.amount_paise, 0);
    const usage = led.filter((l) => l.txn_type === 'DEBIT').reduce((a, l) => a + l.amount_paise, 0);

    // liability
    const liability = customers.reduce((a, c) => a + c.balance_paise, 0);

    const avgSession = done.length ? done.reduce((a, s) => a + s.billed_minutes, 0) / done.length : 0;
    const revenueTotal = done.reduce((a, s) => a + s.charge_paise, 0);

    return { revenueByDay, heat, tableUse, top, newCount, returning: customers.length - newCount, topups, usage, liability, avgSession, revenueTotal, done };
  }, [sessions, customers, ledger, range, tables]);

  const exportCsv = () => {
    const rows = data.revenueByDay.map((r) => [r.day, r.rupees]);
    downloadCsv(`${BRAND.fileStem}-analytics-${range}d.csv`, toCsv(['day', 'revenue_rupees'], rows));
    toast('success', 'Analytics exported');
  };

  if (!ready) return <div className="h-64 animate-pulse rounded-2xl bg-night-700/40" />;

  const maxHeat = Math.max(1, ...data.heat.flat());

  return (
    <Page
      title="Analytics"
      subtitle={`Last ${range} days · ${data.done.length} completed sessions`}
      actions={
        <>
          <div className="flex rounded-xl border border-night-600 bg-night-800/60 p-1">
            {([7, 30, 60] as const).map((r) => (
              <button key={r} onClick={() => setRange(r)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${range === r ? 'bg-brass-500/20 text-brass-300' : 'text-night-300'}`}
              >{r}d</button>
            ))}
          </div>
          <Button variant="outline" onClick={exportCsv}><Download className="h-4 w-4" /> CSV</Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <BigStat icon={<IndianRupee className="h-4 w-4" />} label="Revenue" value={formatPaise(data.revenueTotal)} />
        <BigStat icon={<Clock className="h-4 w-4" />} label="Avg session" value={fmtDurationMin(data.avgSession)} />
        <BigStat icon={<Users className="h-4 w-4" />} label="New vs returning" value={`${data.newCount} / ${data.returning}`} />
        <BigStat icon={<Wallet className="h-4 w-4" />} label="Wallet liability" value={formatPaise(data.liability)} gold />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <h3 className="mb-3 font-display text-sm font-bold   text-night-100">Revenue by day</h3>
          {data.revenueByDay.length === 0 ? <EmptySmall /> : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.revenueByDay}>
                  <defs>
                    <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--color-brass-400)" stopOpacity={0.4} />
                      <stop offset="100%" stopColor="var(--color-brass-400)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--color-night-600)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="day" tick={{ fill: 'var(--color-night-300)', fontSize: 10 }} tickLine={false} axisLine={false} interval={Math.max(0, Math.floor(data.revenueByDay.length / 8))} />
                  <YAxis tick={{ fill: 'var(--color-night-300)', fontSize: 10 }} tickLine={false} axisLine={false} width={40} />
                  <Tooltip contentStyle={{ background: 'var(--color-night-800)', border: '1px solid var(--color-night-500)', borderRadius: 8, fontSize: 12 }} formatter={(v) => [`₹${v}`, 'revenue']} />
                  <Area type="monotone" dataKey="rupees" stroke="var(--color-brass-400)" strokeWidth={2} fill="url(#rev)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card>
          <h3 className="mb-3 font-display text-sm font-bold   text-night-100">Peak hours heatmap</h3>
          <div className="overflow-x-auto">
            <div className="min-w-[420px]">
              {DAYS.map((d, di) => (
                <div key={d} className="mb-1 flex items-center gap-1">
                  <span className="w-8 text-[10px] text-night-400">{d}</span>
                  <div className="flex flex-1 gap-0.5">
                    {Array.from({ length: 24 }, (_, h) => {
                      const v = data.heat[di][h];
                      const intensity = v / maxHeat;
                      return (
                        <div key={h}
                          className="h-5 flex-1 rounded-[3px]"
                          style={{
                            background: v === 0
                              ? 'var(--color-night-800)'
                              : `color-mix(in oklab, var(--color-brass-400) ${18 + intensity * 72}%, var(--color-night-800))`,
                          }}
                          title={`${d} ${h}:00: ₹${Math.round(v)}`}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card>
          <h3 className="mb-3 font-display text-sm font-bold   text-night-100">Table utilisation (hours played)</h3>
          {data.tableUse.length === 0 ? <EmptySmall /> : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.tableUse}>
                  <CartesianGrid stroke="var(--color-night-600)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: 'var(--color-night-300)', fontSize: 10 }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fill: 'var(--color-night-300)', fontSize: 10 }} tickLine={false} axisLine={false} width={36} />
                  <Tooltip contentStyle={{ background: 'var(--color-night-800)', border: '1px solid var(--color-night-500)', borderRadius: 8, fontSize: 12 }} formatter={(v) => [`${v} h`, 'played']} />
                  <Bar dataKey="hours" fill="var(--color-baize-400)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card>
          <h3 className="mb-3 flex items-center gap-2 font-display text-sm font-bold   text-night-100">
            <TrendingUp className="h-4 w-4 text-brass-400" /> Top-up vs usage
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-success/10 p-4 text-center">
              <div className="text-[10px]   text-night-300">Top-ups in</div>
              <div className="stat-num text-2xl text-success">{formatPaise(data.topups)}</div>
            </div>
            <div className="rounded-xl bg-brass-500/10 p-4 text-center">
              <div className="text-[10px]   text-night-300">Usage out</div>
              <div className="stat-num text-2xl text-brass-400">{formatPaise(data.usage)}</div>
            </div>
          </div>
          <h4 className="mb-2 mt-4 text-xs font-bold   text-night-300">Top customers</h4>
          <ul className="space-y-1.5">
            {data.top.map((c, i) => (
              <li key={c.id} className="flex items-center justify-between text-sm">
                <span className="text-night-100">{i + 1}. {c.name}</span>
                <span className="font-bold text-brass-400">{formatPaise(c.lifetime_spend_paise)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {/* Daily close */}
      <Card className="mt-4">
        <h3 className="mb-1 font-display text-sm font-bold   text-night-100">Daily close</h3>
        <p className="mb-3 text-xs text-night-300">Cash vs UPI collected today across top-ups and canteen sales.</p>
        <DailyClose ledger={ledger} />
      </Card>
    </Page>
  );
}

function DailyClose({ ledger }: { ledger: import('../lib/types').WalletTxn[] }) {
  const today = ledger.filter((l) => isToday(l.created_at) && (l.txn_type === 'TOPUP' || l.txn_type === 'REFUND'));
  const cash = today.filter((l) => l.method === 'CASH').reduce((a, l) => a + (l.txn_type === 'TOPUP' ? l.amount_paise : -l.amount_paise), 0);
  const upi = today.filter((l) => l.method === 'UPI').reduce((a, l) => a + (l.txn_type === 'TOPUP' ? l.amount_paise : -l.amount_paise), 0);
  const usage = ledger.filter((l) => isToday(l.created_at) && l.txn_type === 'DEBIT').reduce((a, l) => a + l.amount_paise, 0);
  const bonus = ledger.filter((l) => isToday(l.created_at) && l.txn_type === 'BONUS').reduce((a, l) => a + l.amount_paise, 0);

  const exportClose = () => {
    downloadCsv(`${BRAND.fileStem}-daily-close-${new Date().toLocaleDateString('en-CA')}.csv`,
      toCsv(['metric', 'rupees'], [
        ['cash_collected', cash / 100], ['upi_collected', upi / 100],
        ['total_collected', (cash + upi) / 100], ['usage_debited', usage / 100],
        ['bonus_credit', bonus / 100], ['net_wallet_change', (cash + upi - usage - bonus) / 100],
      ]));
  };

  return (
    <div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl bg-night-700/50 p-4 text-center">
          <div className="text-[10px]   text-night-400">Cash collected</div>
          <div className="stat-num text-xl text-success">{formatPaise(cash)}</div>
        </div>
        <div className="rounded-xl bg-night-700/50 p-4 text-center">
          <div className="text-[10px]   text-night-400">UPI collected</div>
          <div className="stat-num text-xl text-info">{formatPaise(upi)}</div>
        </div>
        <div className="rounded-xl bg-night-700/50 p-4 text-center">
          <div className="text-[10px]   text-night-400">Usage today</div>
          <div className="stat-num text-xl text-brass-400">{formatPaise(usage)}</div>
        </div>
        <div className="rounded-xl bg-night-700/50 p-4 text-center">
          <div className="text-[10px]   text-night-400">Bonus credit</div>
          <div className="stat-num text-xl text-warning">{formatPaise(bonus)}</div>
        </div>
      </div>
      <Button variant="outline" className="mt-3" onClick={exportClose}><Download className="h-4 w-4" /> Export daily close</Button>
    </div>
  );
}

function BigStat({ icon, label, value, gold = false }: {
  icon: React.ReactNode; label: string; value: string; gold?: boolean;
}) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold   text-night-300">{label}</span>
        <span className="text-brass-400">{icon}</span>
      </div>
      <div className={`stat-num mt-2 text-2xl ${gold ? 'text-brass-400' : 'text-night-100'}`}>{value}</div>
    </Card>
  );
}

function EmptySmall() {
  return <div className="flex h-56 items-center justify-center text-sm text-night-400">No data in this range.</div>;
}
