import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Search, UserPlus, Cake, Flame, Sparkles, MessageCircle } from 'lucide-react';
import { Page, Card, Badge, Empty, Avatar, Button, Modal } from '../components/ui';
import { useToast } from '../components/Toast';
import { useClub } from '../lib/store';
import { formatPaise } from '../lib/money';
import { fmtDate, daysSince } from '../lib/time';
import * as api from '../lib/api';
import type { CustomerFull } from '../lib/types';

type Segment = 'all' | 'new' | 'regular' | 'vip' | 'dormant' | 'low';

const SEGMENTS: { id: Segment; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'new', label: 'New' },
  { id: 'regular', label: 'Regular' },
  { id: 'vip', label: 'VIP' },
  { id: 'dormant', label: 'Dormant' },
  { id: 'low', label: 'Low balance' },
];

export function Customers() {
  const { customers, ready, refresh } = useClub();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [seg, setSeg] = useState<Segment>('all');
  const [toolsOpen, setToolsOpen] = useState(false);
  const [tierEditOpen, setTierEditOpen] = useState(false);

  const filtered = useMemo(() => {
    let list = [...customers].sort((a, b) => b.lifetime_spend_paise - a.lifetime_spend_paise);
    const s = q.trim().toLowerCase();
    if (s) list = list.filter((c) => c.name.toLowerCase().includes(s) || c.phone.includes(s) || c.tags.some((t) => t.includes(s)));
    if (seg === 'new') list = list.filter((c) => c.tags.includes('new') || (daysSince(c.joined_at) ?? 999) < 30);
    if (seg === 'vip') list = list.filter((c) => c.tags.includes('vip'));
    if (seg === 'dormant') list = list.filter((c) => (daysSince(c.last_visit_at) ?? 999) > 45);
    if (seg === 'low') list = list.filter((c) => c.balance_paise < 5000);
    return list;
  }, [customers, q, seg]);

  if (!ready) return <div className="h-64 animate-pulse rounded-2xl bg-night-700/40" />;

  return (
    <Page
      title="Customers"
      subtitle={`${customers.length} members · segmented CRM and marketing tools`}
      actions={
        <>
          <Button variant="outline" onClick={() => setToolsOpen(true)}>
            <Sparkles className="h-4 w-4" /> Marketing tools
          </Button>
          <Button variant="outline" onClick={() => setTierEditOpen(true)}>Loyalty tiers</Button>
          <Button onClick={() => navigate('/counter')}>
            <UserPlus className="h-4 w-4" /> New customer
          </Button>
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-night-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, phone, tag…"
            className="w-full pl-9" />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {SEGMENTS.map((s) => (
            <button key={s.id} onClick={() => setSeg(s.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                seg === s.id ? 'bg-brass-500 text-baize-950' : 'bg-night-700/70 text-night-200 hover:bg-night-600'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <Empty title="No customers here" detail="Try a different search or segment." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((c) => (
            <CustomerCard key={c.id} customer={c} onClick={() => navigate(`/customers/${c.id}`)} />
          ))}
        </div>
      )}

      <MarketingToolsModal open={toolsOpen} onClose={() => setToolsOpen(false)} customers={customers} />
      <TierEditModal open={tierEditOpen} onClose={() => setTierEditOpen(false)} onDone={refresh} />
    </Page>
  );
}

function CustomerCard({ customer, onClick }: { customer: CustomerFull; onClick: () => void }) {
  const dormant = (daysSince(customer.last_visit_at) ?? 999) > 45;
  return (
    <motion.button
      whileHover={{ y: -3 }}
      onClick={onClick}
      className={`surface felt p-4 text-left transition ${dormant ? 'border-warning/30' : 'hover:border-brass-500'}`}
    >
      <div className="flex items-center gap-3">
        <Avatar name={customer.name} size={44} color={customer.tier.color} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-base font-bold text-night-100">{customer.name}</div>
          <div className="text-xs text-night-400">{customer.phone}</div>
        </div>
        <Badge color={customer.tier.color}>{customer.tier.name}</Badge>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg bg-night-700/50 px-2 py-1.5">
          <div className="text-[9px] uppercase tracking-wider text-night-400">Balance</div>
          <div className="text-sm font-bold text-brass-400">{formatPaise(customer.balance_paise)}</div>
        </div>
        <div className="rounded-lg bg-night-700/50 px-2 py-1.5">
          <div className="text-[9px] uppercase tracking-wider text-night-400">Lifetime</div>
          <div className="text-sm font-bold text-night-100">{formatPaise(customer.lifetime_spend_paise)}</div>
        </div>
        <div className="rounded-lg bg-night-700/50 px-2 py-1.5">
          <div className="text-[9px] uppercase tracking-wider text-night-400">Last seen</div>
          <div className="text-sm font-bold text-night-100">
            {dormant ? <span className="text-warning">{daysSince(customer.last_visit_at)}d ago</span>
              : fmtDate(customer.last_visit_at).replace(/ \d+$/, '')}
          </div>
        </div>
      </div>
    </motion.button>
  );
}

// ── marketing tools ───────────────────────────────────────────────────
function MarketingToolsModal({ open, onClose, customers }: {
  open: boolean; onClose: () => void; customers: CustomerFull[];
}) {
  const dormant = customers.filter((c) => (daysSince(c.last_visit_at) ?? 999) > 45);
  const birthdays = customers.filter((c) => {
    if (!c.birthday) return false;
    const d = new Date(c.birthday);
    const now = new Date();
    return d.getMonth() === now.getMonth() && Math.abs(d.getDate() - now.getDate()) <= 10;
  });
  const top10 = [...customers].sort((a, b) => b.lifetime_spend_paise - a.lifetime_spend_paise).slice(0, 10);

  const wa = (c: CustomerFull, msg: string) => {
    const phone = c.phone.replace(/\D/g, '');
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const winback = (c: CustomerFull) => wa(c, `Hi ${c.name}! We miss you at the club. Your table is waiting — come play this week! 🎱`);
  const bday = (c: CustomerFull) => wa(c, `Happy birthday ${c.name}! 🎉 A free frame is on us this week — see you at the club!`);

  return (
    <Modal open={open} onClose={onClose} title="Marketing tools" wide>
      <div className="grid gap-4 md:grid-cols-3">
        <div className="surface p-4">
          <h4 className="font-display text-sm font-bold text-warning">Win-back list ({dormant.length})</h4>
          <p className="mb-2 text-[11px] text-night-300">No visit in 45+ days</p>
          {dormant.length === 0 && <p className="text-xs text-night-400">Everyone is active!</p>}
          {dormant.map((c) => (
            <div key={c.id} className="mt-2 flex items-center justify-between gap-2">
              <span className="truncate text-xs text-night-100">{c.name}</span>
              <button onClick={() => winback(c)} className="flex items-center gap-1 rounded-lg bg-success/15 px-2 py-1 text-[10px] font-bold text-success hover:bg-success/25">
                <MessageCircle className="h-3 w-3" /> WhatsApp
              </button>
            </div>
          ))}
        </div>
        <div className="surface p-4">
          <h4 className="font-display text-sm font-bold text-brass-400">Birthdays now ({birthdays.length})</h4>
          <p className="mb-2 text-[11px] text-night-300">Next 10 days</p>
          {birthdays.length === 0 && <p className="text-xs text-night-400">No birthdays this window.</p>}
          {birthdays.map((c) => (
            <div key={c.id} className="mt-2 flex items-center justify-between gap-2">
              <span className="truncate text-xs text-night-100">{c.name}</span>
              <button onClick={() => bday(c)} className="flex items-center gap-1 rounded-lg bg-success/15 px-2 py-1 text-[10px] font-bold text-success hover:bg-success/25">
                <MessageCircle className="h-3 w-3" /> WhatsApp
              </button>
            </div>
          ))}
        </div>
        <div className="surface p-4">
          <h4 className="font-display text-sm font-bold text-info">Top 10 spenders</h4>
          <ol className="mt-2 space-y-1">
            {top10.map((c, i) => (
              <li key={c.id} className="flex items-center justify-between text-xs">
                <span className="truncate text-night-100">{i + 1}. {c.name}</span>
                <span className="font-bold text-brass-400">{formatPaise(c.lifetime_spend_paise)}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Modal>
  );
}

// ── tier editor ───────────────────────────────────────────────────────
function TierEditModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => Promise<void> }) {
  const { tiers } = useClub();
  const { toast } = useToast();
  const [rows, setRows] = useState(tiers.map((t) => ({ ...t, rupees: t.min_lifetime_spend_paise / 100 })));

  const save = async () => {
    try {
      await Promise.all(rows.map((r) =>
        supabaseUpdateTier(r.id, Math.round(r.rupees * 100), r.perks)));
      toast('success', 'Tiers saved');
      await onDone();
      onClose();
    } catch {
      toast('error', 'Could not save tiers');
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Loyalty tiers">
      <p className="mb-4 text-xs text-night-300">Members upgrade automatically when lifetime spend crosses the threshold.</p>
      <div className="space-y-3">
        {rows.map((r, i) => (
          <div key={r.id} className="surface flex items-center gap-3 p-3">
            <Badge color={r.color}>{r.name}</Badge>
            <div className="flex-1">
              <label className="text-[10px] uppercase tracking-wider text-night-400">Min lifetime spend (₹)</label>
              <input type="number" value={r.rupees} min={0}
                onChange={(e) => setRows((rs) => rs.map((x, j) => j === i ? { ...x, rupees: parseFloat(e.target.value || '0') } : x))}
                className="w-full" />
            </div>
            <div className="flex-1">
              <label className="text-[10px] uppercase tracking-wider text-night-400">Perks</label>
              <input value={r.perks}
                onChange={(e) => setRows((rs) => rs.map((x, j) => j === i ? { ...x, perks: e.target.value } : x))}
                className="w-full" />
            </div>
          </div>
        ))}
      </div>
      <Button className="mt-4 w-full" onClick={save}>Save tiers</Button>
    </Modal>
  );
}

import { supabase } from '../lib/supabase';
async function supabaseUpdateTier(id: string, minPaise: number, perks: string) {
  const { error } = await supabase.from('loyalty_tiers').update({ min_lifetime_spend_paise: minPaise, perks }).eq('id', id);
  if (error) throw error;
}
