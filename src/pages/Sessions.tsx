import { useMemo, useState } from 'react';
import { History, Download } from 'lucide-react';
import { Page, Card, Badge, Button, Empty, Drawer } from '../components/ui';
import { useClub } from '../lib/store';
import { useToast } from '../components/Toast';
import { formatPaise } from '../lib/money';
import { fmtDateTime, fmtDurationMin } from '../lib/time';
import { toCsv, downloadCsv } from '../lib/csv';
import type { Session } from '../lib/types';
import { BRAND } from '../lib/brand';

export function Sessions() {
  const { sessions, customers, tables, ready } = useClub();
  const { toast } = useToast();
  const [q, setQ] = useState('');
  const [gameType, setGameType] = useState('ALL');
  const [detail, setDetail] = useState<Session | null>(null);

  const filtered = useMemo(() => {
    return sessions.filter((s) => {
      if (gameType !== 'ALL' && s.game_type !== gameType) return false;
      if (q.trim()) {
        const c = customers.find((x) => x.id === s.customer_id);
        const t = tables.find((x) => x.id === s.table_id);
        const str = `${c?.name} ${t?.name} ${s.staff_name}`.toLowerCase();
        if (!str.includes(q.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [sessions, customers, tables, q, gameType]);

  const exportCsv = () => {
    const rows = filtered.map((s) => {
      const c = customers.find((x) => x.id === s.customer_id);
      const t = tables.find((x) => x.id === s.table_id);
      return [s.started_at, s.ended_at ?? '', t?.name ?? '', c?.name ?? '', s.game_type,
        s.status, s.billed_minutes, s.charge_paise / 100, s.staff_name];
    });
    downloadCsv(`${BRAND.fileStem}-sessions-${new Date().toISOString().slice(0, 10)}.csv`,
      toCsv(['start', 'end', 'table', 'player', 'game', 'status', 'minutes', 'charge_rupees', 'staff'], rows));
    toast('success', 'Sessions exported');
  };

  if (!ready) return <div className="h-64 animate-pulse rounded-2xl bg-night-700/40" />;

  return (
    <Page
      title="Sessions"
      subtitle={`${filtered.length} sessions · tap a row for the billing breakdown`}
      actions={<Button variant="outline" onClick={exportCsv}><Download className="h-4 w-4" /> CSV</Button>}
    >
      <div className="flex flex-wrap gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search player, table, staff…" className="min-w-56 flex-1" />
        <select value={gameType} onChange={(e) => setGameType(e.target.value)} className="w-44">
          <option value="ALL">All game types</option>
          <option value="SNOOKER">Snooker</option>
          <option value="WINNER_STAYS">Winner Stays</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <Empty icon={<History className="h-7 w-7" />} title="No sessions found" detail="Sessions appear here once members start playing." />
      ) : (
        <Card padded={false} className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-night-600/60 text-left text-[10px]   text-night-400">
                <th className="px-5 py-3">Start</th>
                <th className="px-5 py-3">Player</th>
                <th className="px-5 py-3">Table</th>
                <th className="px-5 py-3">Game</th>
                <th className="px-5 py-3">Duration</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Charge</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-night-600/30">
              {filtered.slice(0, 120).map((s) => {
                const c = customers.find((x) => x.id === s.customer_id);
                const t = tables.find((x) => x.id === s.table_id);
                return (
                  <tr key={s.id} onClick={() => setDetail(s)} className="cursor-pointer hover:bg-night-700/30">
                    <td className="whitespace-nowrap px-5 py-2.5 text-xs text-night-300">{fmtDateTime(s.started_at)}</td>
                    <td className="px-5 py-2.5 font-medium text-night-100">{c?.name ?? '—'}</td>
                    <td className="px-5 py-2.5 text-xs text-night-300">{t?.name ?? '—'}</td>
                    <td className="px-5 py-2.5 text-xs text-night-300">{s.game_type === 'WINNER_STAYS' ? 'Winner Stays' : 'Snooker'}</td>
                    <td className="px-5 py-2.5 text-xs text-night-300">
                      {s.status === 'COMPLETED' ? fmtDurationMin(s.billed_minutes) : 'ongoing'}
                    </td>
                    <td className="px-5 py-2.5">
                      <Badge color={s.status === 'COMPLETED' ? '#7b8fa3' : s.status === 'PAUSED' ? '#fbbf24' : '#34d399'}>{s.status}</Badge>
                    </td>
                    <td className="px-5 py-2.5 text-right font-bold text-brass-400">
                      {s.charge_paise ? formatPaise(s.charge_paise) : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      <Drawer open={!!detail} onClose={() => setDetail(null)} title="Session detail">
        {detail && (() => {
          const c = customers.find((x) => x.id === detail.customer_id);
          const t = tables.find((x) => x.id === detail.table_id);
          const snap = detail.pricing_snapshot as Record<string, unknown>;
          return (
            <div className="space-y-4 text-sm">
              <div className="surface p-4">
                <div className="font-display text-lg font-bold text-night-100">{c?.name}</div>
                <div className="text-xs text-night-300">{t?.name} · {detail.game_type === 'WINNER_STAYS' ? 'Winner Stays' : 'Snooker'}</div>
              </div>
              <Row label="Started" value={fmtDateTime(detail.started_at)} />
              <Row label="Ended" value={detail.ended_at ? fmtDateTime(detail.ended_at) : 'in progress'} />
              <Row label="Duration" value={detail.status === 'COMPLETED' ? fmtDurationMin(detail.billed_minutes) : '—'} />
              <Row label="Staff" value={detail.staff_name || '—'} />
              <div className="surface p-4">
                <div className="mb-2 text-[10px] font-bold   text-night-400">Billing breakdown</div>
                <Row label="Mode" value={String(snap.mode ?? '—')} />
                {snap.mode === 'PER_MINUTE' && (
                  <>
                    <Row label="Per-minute rate" value={formatPaise(Number(snap.per_minute_paise ?? 0))} />
                    <Row label="Minimum charge" value={`${snap.min_charge_minutes} min`} />
                    <Row label="Rounding" value={`up to ${snap.rounding_minutes} min`} />
                  </>
                )}
                {snap.mode === 'FIXED_SLOT' && (
                  <>
                    <Row label="Slot length" value={`${snap.slot_minutes} min`} />
                    <Row label="Slot price" value={formatPaise(Number(snap.slot_price_paise ?? 0))} />
                  </>
                )}
                <div className="mt-2 flex justify-between border-t border-night-600 pt-2 font-bold">
                  <span className="text-night-100">Total charged</span>
                  <span className="text-brass-400">{formatPaise(detail.charge_paise)}</span>
                </div>
              </div>
            </div>
          );
        })()}
      </Drawer>
    </Page>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between py-1 text-sm">
      <span className="text-night-300">{label}</span>
      <span className="font-medium text-night-100">{value}</span>
    </div>
  );
}
