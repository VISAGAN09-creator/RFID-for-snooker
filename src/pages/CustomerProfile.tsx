import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeft, Clock, Gamepad2, Trophy, CalendarClock, StickyNote,
  History, Wallet, Send, Package,
} from 'lucide-react';
import { Page, Card, Button, Badge, Empty, Avatar, Modal } from '../components/ui';
import { VirtualCard } from '../components/VirtualCard';
import { supabase } from '../lib/supabase';
import { useClub } from '../lib/store';
import { formatPaise } from '../lib/money';
import { fmtDateTime, fmtDurationMin, hourOfDayIST, daysSince, fmtDate } from '../lib/time';
import * as api from '../lib/api';
import type { CustomerFull } from '../lib/types';

export function CustomerProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { customers, sessions, tables, ledger, ready, refresh, products, bookings } = useClub();
  const customer = customers.find((c) => c.id === id);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [pkgOpen, setPkgOpen] = useState(false);
  const [packages, setPackages] = useState<import('../lib/types').Package[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (pkgOpen && packages.length === 0) {
      api.fetchPackages().then(setPackages).catch(() => setPackages([]));
    }
  }, [pkgOpen, packages.length]);

  const custSessions = useMemo(
    () => sessions.filter((s) => s.customer_id === id),
    [sessions, id],
  );
  const custLedger = useMemo(
    () => ledger.filter((l) => l.customer_id === id).slice(0, 40),
    [ledger, id],
  );

  const stats = useMemo(() => {
    if (!customer) return null;
    const done = custSessions.filter((s) => s.status === 'COMPLETED');
    const avgMin = done.length ? done.reduce((a, s) => a + s.billed_minutes, 0) / done.length : 0;
    const favTable = (() => {
      const counts = new Map<string, number>();
      done.forEach((s) => counts.set(s.table_id, (counts.get(s.table_id) || 0) + 1));
      const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
      return top ? tables.find((t) => t.id === top[0])?.name : '—';
    })();
    const peak = (() => {
      const counts = new Array(24).fill(0);
      done.forEach((s) => counts[hourOfDayIST(s.started_at)]++);
      const top = counts.indexOf(Math.max(...counts));
      return done.length ? `${top}:00` : '—';
    })();
    const visits = new Set(done.map((s) => new Date(s.started_at).toDateString())).size;
    return { avgMin, favTable, peak, visits, done };
  }, [customer, custSessions, tables]);

  if (!ready) return <div className="h-64 animate-pulse rounded-2xl bg-night-700/40" />;
  if (!customer) return <Empty title="Customer not found" action={<Button onClick={() => navigate('/customers')}>Back to customers</Button>} />;

  const waMsg = `Hi ${customer.name}! Thanks for playing at the club. See you at your next frame!`;

  const buyPackage = async (pkg: { id: string; name: string; hours: number; price_paise: number }) => {
    setBusy(true);
    try {
      await supabase.from('customer_packages').insert({
        package_id: pkg.id,
        customer_id: customer.id,
        total_minutes: pkg.hours * 60,
        remaining_minutes: pkg.hours * 60,
      });
      await api.topup({ customerId: customer.id, amountPaise: pkg.price_paise, method: 'CASH', staff: 'Ravi (Staff)' });
      await api.addAudit({ actor: 'Ravi (Staff)', action: 'PACKAGE_SOLD', entity: 'customer_packages', after: { pkg: pkg.name, customer: customer.name } });
      await refresh();
      setPkgOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const saveNote = async () => {
    await api.updateCustomer(customer.id, { notes: noteText || customer.notes });
    setNoteOpen(false);
    await refresh();
  };

  return (
    <Page
      title={customer.name}
      subtitle={`Member since ${fmtDate(customer.joined_at)} · ${customer.phone}`}
      actions={
        <>
          <Button variant="ghost" onClick={() => navigate('/customers')}><ArrowLeft className="h-4 w-4" /> Back</Button>
          <Button variant="outline" onClick={() => { setNoteOpen(true); setNoteText(customer.notes); }}>
            <StickyNote className="h-4 w-4" /> Edit note
          </Button>
          <Button variant="outline" onClick={() => setPkgOpen(true)}><Package className="h-4 w-4" /> Sell package</Button>
          <Button onClick={() => window.open(`https://wa.me/${customer.phone.replace(/\D/g, '')}?text=${encodeURIComponent(waMsg)}`, '_blank')}>
            <Send className="h-4 w-4" /> WhatsApp
          </Button>
        </>
      }
    >
      <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
        <div className="space-y-4">
          <VirtualCard customer={customer} />
          <Card>
            <div className="flex items-center gap-3">
              <Avatar name={customer.name} size={48} color={customer.tier.color} />
              <div>
                <div className="font-display text-lg font-bold text-night-100">{customer.tier.name} member</div>
                <div className="text-xs text-night-300">{customer.tier.perks}</div>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Stat icon={<Wallet className="h-3.5 w-3.5" />} label="Balance" value={formatPaise(customer.balance_paise)} gold />
              <Stat icon={<Trophy className="h-3.5 w-3.5" />} label="Lifetime spend" value={formatPaise(customer.lifetime_spend_paise)} />
              <Stat icon={<CalendarClock className="h-3.5 w-3.5" />} label="Visits" value={String(stats?.visits ?? 0)} />
              <Stat icon={<Clock className="h-3.5 w-3.5" />} label="Avg session" value={fmtDurationMin(stats?.avgMin ?? 0)} />
              <Stat icon={<Gamepad2 className="h-3.5 w-3.5" />} label="Favourite table" value={stats?.favTable ?? '—'} />
              <Stat icon={<Clock className="h-3.5 w-3.5" />} label="Peak hour" value={stats?.peak ?? '—'} />
            </div>
            <div className="mt-3 text-xs text-night-300">
              Last visit: {customer.last_visit_at ? `${fmtDateTime(customer.last_visit_at)}` : 'never'}
              {daysSince(customer.last_visit_at) != null && (daysSince(customer.last_visit_at) ?? 0) > 45 && (
                <span className="ml-2 font-bold text-warning">dormant</span>
              )}
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <h3 className="mb-3 flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wider text-night-100">
              <History className="h-4 w-4 text-brass-400" /> Timeline
            </h3>
            {custLedger.length === 0 ? (
              <p className="text-sm text-night-300">No wallet activity yet.</p>
            ) : (
              <ol className="relative space-y-3 border-l border-night-600 pl-5">
                {custLedger.map((t) => (
                  <li key={t.id} className="relative">
                    <span className={`absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full ${
                      t.txn_type === 'TOPUP' || t.txn_type === 'BONUS' ? 'bg-success' : t.txn_type === 'DEBIT' ? 'bg-brass-500' : 'bg-night-400'}`}
                    />
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-sm font-semibold text-night-100">{t.txn_type}</span>
                        <span className="ml-2 text-xs text-night-300">{t.description}</span>
                      </div>
                      <div className="text-right">
                        <div className={`text-sm font-bold ${t.txn_type === 'TOPUP' || t.txn_type === 'BONUS' ? 'text-success' : 'text-brass-400'}`}>
                          {t.txn_type === 'TOPUP' || t.txn_type === 'BONUS' ? '+' : '−'}{formatPaise(t.amount_paise)}
                        </div>
                        <div className="text-[10px] text-night-400">{fmtDateTime(t.created_at)}</div>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      </div>

      {/* note modal */}
      <Modal open={noteOpen} onClose={() => setNoteOpen(false)} title="Notes">
        <textarea value={noteText} onChange={(e) => setNoteText(e.target.value)} rows={4} className="w-full" placeholder="Anything worth remembering about this customer…" />
        <Button className="mt-3 w-full" onClick={saveNote}>Save note</Button>
      </Modal>

      {/* package modal */}
      <Modal open={pkgOpen} onClose={() => setPkgOpen(false)} title="Sell a package">
        <div className="space-y-2">
          {packages.filter((p) => p.active).map((p) => (
            <div key={p.id} className="surface flex items-center justify-between p-4">
              <div>
                <div className="font-display font-bold text-night-100">{p.name}</div>
                <div className="text-xs text-night-300">{p.hours} hours</div>
              </div>
              <Button disabled={busy} onClick={() => buyPackage(p)}>{formatPaise(p.price_paise)}</Button>
            </div>
          ))}
        </div>
      </Modal>
    </Page>
  );
}

function Stat({ icon, label, value, gold = false }: {
  icon: React.ReactNode; label: string; value: string; gold?: boolean;
}) {
  return (
    <div className="rounded-xl bg-night-700/50 px-3 py-2">
      <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-night-400">{icon} {label}</div>
      <div className={`mt-0.5 text-sm font-bold ${gold ? 'text-brass-400' : 'text-night-100'}`}>{value}</div>
    </div>
  );
}
