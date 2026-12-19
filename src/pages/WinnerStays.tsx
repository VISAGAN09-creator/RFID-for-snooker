import { useMemo, useState } from 'react';
import { Trophy, Flame, UserPlus, LogOut, Crown } from 'lucide-react';
import { Page, Card, Badge, Button, Empty, Avatar, Modal, CountUp } from '../components/ui';
import { useClub } from '../lib/store';
import { useToast } from '../components/Toast';
import * as api from '../lib/api';
import { formatPaise } from '../lib/money';
import { fmtTime } from '../lib/time';

export function WinnerStays() {
  const { tables, frames, queue, customers, ready, settings, refresh } = useClub();
  const { toast } = useToast();
  const [addOpen, setAddOpen] = useState<string | null>(null);
  const [resultOpen, setResultOpen] = useState<string | null>(null);

  const wsTables = tables.filter((t) => t.table_type === 'WINNER_STAYS');

  const leaderboard = useMemo(() => {
    const map = new Map<string, { wins: number; frames: number; bestStreak: number; currentStreak: number }>();
    frames.forEach((f) => {
      const w = map.get(f.winner_id) || { wins: 0, frames: 0, bestStreak: 0, currentStreak: 0 };
      w.frames += 1;
      if (f.winner_id === f.champion_id) {
        // count wins generally below
      }
      w.wins += 1;
      w.bestStreak = Math.max(w.bestStreak, f.winner_streak);
      w.currentStreak = f.winner_streak;
      map.set(f.winner_id, w);
      const l = map.get(f.loser_id) || { wins: 0, frames: 0, bestStreak: 0, currentStreak: 0 };
      l.frames += 1;
      map.set(f.loser_id, l);
    });
    return [...map.entries()]
      .map(([id, v]) => ({ id, ...v, winRate: v.frames ? Math.round((v.wins / v.frames) * 100) : 0 }))
      .sort((a, b) => b.wins - a.wins || b.bestStreak - a.bestStreak);
  }, [frames]);

  if (!ready) return <div className="h-64 animate-pulse rounded-2xl bg-night-700/40" />;

  return (
    <Page
      title="Winner Stays Board"
      subtitle={`Loser's game · frame fee ${formatPaise(settings?.frame_fee_paise ?? 10000)} · ${settings?.frame_payer === 'LOSER_PAYS' ? 'loser pays' : 'split between players'}. Rules can be changed anytime in Settings.`}
    >
      {wsTables.length === 0 ? (
        <Empty icon={<Trophy className="h-7 w-7" />} title="No Winner Stays tables" detail="Mark a table as WINNER_STAYS in Settings to use this board." />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {wsTables.map((t) => {
            const tf = frames.filter((f) => f.table_id === t.id);
            const champion = tf[0] ? customers.find((c) => c.id === tf[0].winner_id) : null;
            const streak = tf[0]?.winner_streak ?? 0;
            const tq = queue.filter((q) => q.table_id === t.id);
            return (
              <Card key={t.id} className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-bold text-night-100">{t.name}</h3>
                  <Badge color="#fbbf24">{t.status}</Badge>
                </div>

                {champion ? (
                  <div className="surface flex items-center gap-4 p-4">
                    <Crown className="h-8 w-8 text-brass-400" />
                    <Avatar name={champion.name} size={48} color={champion.tier.color} />
                    <div className="flex-1">
                      <div className="font-display text-lg font-bold text-night-100">{champion.name}</div>
                      <div className="flex items-center gap-1 text-xs font-bold text-warning">
                        <Flame className="h-3.5 w-3.5" /> {streak}-frame streak
                      </div>
                    </div>
                    <Button variant="primary" onClick={() => setResultOpen(t.id)}>Frame result</Button>
                  </div>
                ) : (
                  <p className="text-sm text-night-300">No frames played yet — start the table from the Live Floor.</p>
                )}

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-night-300">Challenger queue</span>
                    <Button size="sm" variant="outline" onClick={() => setAddOpen(t.id)}>
                      <UserPlus className="h-3.5 w-3.5" /> Add player
                    </Button>
                  </div>
                  {tq.length === 0 ? (
                    <p className="rounded-xl bg-night-700/40 px-4 py-3 text-sm text-night-300">Queue is empty. Players tap in to challenge.</p>
                  ) : (
                    <ol className="space-y-2">
                      {tq.map((q, i) => {
                        const c = customers.find((x) => x.id === q.customer_id);
                        return (
                          <li key={q.id} className="flex items-center gap-3 rounded-xl bg-night-700/40 px-4 py-2.5">
                            <span className="font-display font-bold text-brass-400">#{i + 1}</span>
                            <Avatar name={c?.name || '?'} size={28} />
                            <span className="flex-1 text-sm font-semibold text-night-100">{c?.name}</span>
                            <span className="text-[10px] text-night-400">since {fmtTime(q.joined_at)}</span>
                            <button onClick={async () => { await api.leaveQueue(q.id); await refresh(); }}
                              className="rounded-lg p-1.5 text-night-400 hover:bg-danger/20 hover:text-danger" title="Remove from queue">
                              <LogOut className="h-3.5 w-3.5" />
                            </button>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </div>

                {tf.length > 0 && (
                  <div>
                    <div className="mb-2 text-xs font-bold uppercase tracking-wider text-night-300">Recent frames</div>
                    <ul className="space-y-1.5">
                      {tf.slice(0, 6).map((f) => {
                        const w = customers.find((c) => c.id === f.winner_id);
                        const l = customers.find((c) => c.id === f.loser_id);
                        return (
                          <li key={f.id} className="flex items-center justify-between rounded-lg bg-night-700/30 px-3 py-2 text-xs">
                            <span className="text-night-100"><b>{w?.name}</b> beat {l?.name}</span>
                            <span className="text-night-400">{fmtTime(f.played_at)} · {formatPaise(f.loser_paid_paise)} charged</span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Leaderboard */}
      <Card className="mt-6">
        <h3 className="mb-3 flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wider text-night-100">
          <Trophy className="h-4 w-4 text-brass-400" /> Leaderboard
        </h3>
        {leaderboard.length === 0 ? (
          <p className="text-sm text-night-300">No frames recorded yet. Time to crown a champion.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {leaderboard.slice(0, 9).map((p, i) => {
              const c = customers.find((x) => x.id === p.id);
              if (!c) return null;
              return (
                <div key={p.id} className="surface flex items-center gap-3 p-3">
                  <span className={`stat-num w-6 text-center text-lg ${i === 0 ? 'text-brass-400' : 'text-night-400'}`}>{i + 1}</span>
                  <Avatar name={c.name} size={34} color={c.tier.color} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-night-100">{c.name}</div>
                    <div className="text-[11px] text-night-400">
                      <CountUp value={p.wins} format={String} /> wins · {p.winRate}% win rate
                    </div>
                  </div>
                  {p.currentStreak > 1 && (
                    <Badge color="#fbbf24"><Flame className="h-3 w-3" /> {p.currentStreak}</Badge>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* add player modal */}
      <Modal open={!!addOpen} onClose={() => setAddOpen(null)} title="Add challenger to queue">
        <p className="mb-3 text-xs text-night-300">Have the player tap their card (or click below) to join the queue.</p>
        <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto">
          {customers.filter((c) => c.balance_paise >= (settings?.frame_fee_paise ?? 10000) / 2).map((c) => (
            <button key={c.id}
              onClick={async () => {
                if (!addOpen) return;
                try {
                  await api.joinQueue(addOpen, c.id);
                  toast('success', `${c.name} joined the queue`);
                  setAddOpen(null);
                  await refresh();
                } catch (e) {
                  toast('error', 'Could not add', e instanceof Error ? e.message : 'error');
                }
              }}
              className="surface flex items-center gap-2 p-2.5 text-left text-sm text-night-100 hover:border-brass-500"
            >
              <Avatar name={c.name} size={26} />
              <span className="truncate">{c.name}</span>
            </button>
          ))}
        </div>
      </Modal>

      {/* frame result modal */}
      <Modal open={!!resultOpen} onClose={() => setResultOpen(null)} title="Frame result">
        {resultOpen && (() => {
          const tf = frames.filter((f) => f.table_id === resultOpen);
          const champion = tf[0] ? customers.find((c) => c.id === tf[0].winner_id) : null;
          const challenger = queue.filter((q) => q.table_id === resultOpen)[0];
          const chCust = challenger ? customers.find((c) => c.id === challenger.customer_id) : null;
          if (!champion || !chCust) return <p className="text-sm text-night-300">Need a champion and a queued challenger.</p>;
          return (
            <div className="space-y-3">
              <p className="text-sm text-night-300">Who won the frame?</p>
              <div className="grid grid-cols-2 gap-3">
                <Button variant="success" size="lg" onClick={async () => {
                  await api.recordFrame({ tableId: resultOpen, winnerId: champion.id, loserId: chCust.id, staff: 'Ravi (Staff)' });
                  setResultOpen(null); await refresh();
                }}>{champion.name}</Button>
                <Button variant="success" size="lg" onClick={async () => {
                  await api.recordFrame({ tableId: resultOpen, winnerId: chCust.id, loserId: champion.id, staff: 'Ravi (Staff)' });
                  setResultOpen(null); await refresh();
                }}>{chCust.name}</Button>
              </div>
              <p className="text-center text-xs text-night-400">Winner stays on. Loser pays the frame fee automatically.</p>
            </div>
          );
        })()}
      </Modal>
    </Page>
  );
}
