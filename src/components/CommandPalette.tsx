import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Command, Search, CornerDownLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useClub } from '../lib/store';
import { formatPaise } from '../lib/money';
import { BRAND } from '../lib/brand';

interface Item {
  id: string;
  label: string;
  hint?: string;
  section: string;
  route?: string;
  action?: () => void;
}

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { customers, tables } = useClub();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);

  const items = useMemo<Item[]>(() => {
    const out: Item[] = [
      { id: 'nav-floor', label: 'Live Floor', section: 'Go to', route: '/' },
      { id: 'nav-counter', label: 'Counter', section: 'Go to', route: '/counter' },
      { id: 'nav-customers', label: 'Customers', section: 'Go to', route: '/customers' },
      { id: 'nav-cards', label: 'Cards', section: 'Go to', route: '/cards' },
      { id: 'nav-ledger', label: 'Wallet & Ledger', section: 'Go to', route: '/ledger' },
      { id: 'nav-sessions', label: 'Sessions', section: 'Go to', route: '/sessions' },
      { id: 'nav-ws', label: 'Winner Stays Board', section: 'Go to', route: '/winner-stays' },
      { id: 'nav-bookings', label: 'Bookings', section: 'Go to', route: '/bookings' },
      { id: 'nav-canteen', label: 'Canteen', section: 'Go to', route: '/canteen' },
      { id: 'nav-analytics', label: 'Analytics', section: 'Go to', route: '/analytics' },
      { id: 'nav-settings', label: 'Settings', section: 'Go to', route: '/settings' },
    ];
    customers.slice(0, 200).forEach((c) => {
      out.push({
        id: `cust-${c.id}`, label: c.name, hint: `${formatPaise(c.balance_paise)} · ${c.tier.name}`,
        section: 'Customers', route: `/customers/${c.id}`,
      });
    });
    tables.forEach((t) => {
      out.push({ id: `tbl-${t.id}`, label: t.name, hint: t.status, section: 'Tables', route: '/' });
    });
    return out;
  }, [customers, tables]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return items.slice(0, 12);
    return items.filter((i) => i.label.toLowerCase().includes(s)).slice(0, 12);
  }, [items, q]);

  useEffect(() => { setSel(0); }, [q]);

  useEffect(() => {
    if (!open) setQ('');
  }, [open]);

  const go = (item: Item) => {
    if (item.action) item.action();
    else if (item.route) navigate(item.route);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, filtered.length - 1)); }
      if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
      if (e.key === 'Enter' && filtered[sel]) { e.preventDefault(); go(filtered[sel]); }
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  if (!open) return null;

  let lastSection = '';

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-[88] flex items-start justify-center bg-baize-950/70 p-4 pt-[12vh] backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: -16, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -16, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="surface w-full max-w-xl overflow-hidden"
      >
        <div className="flex items-center gap-3 border-b border-night-600/60 px-4 py-3">
          <Search className="h-4 w-4 text-night-400" />
          <input
            autoFocus value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="Search customers, tables, pages…"
            className="w-full border-0 bg-transparent p-0 text-sm text-night-100 placeholder-night-400 focus:ring-0"
            style={{ boxShadow: 'none' }}
          />
          <kbd className="rounded border border-night-600 px-1.5 py-0.5 text-[10px] text-night-400">ESC</kbd>
        </div>
        <div className="max-h-80 overflow-y-auto p-2">
          {filtered.length === 0 && (
            <div className="px-4 py-8 text-center text-sm text-night-300">No matches for “{q}”.</div>
          )}
          {filtered.map((item, i) => {
            const showSection = item.section !== lastSection;
            lastSection = item.section;
            return (
              <React.Fragment key={item.id}>
                {showSection && (
                  <div className="px-3 pb-1 pt-2 text-[10px] font-bold   text-night-400">{item.section}</div>
                )}
                <button
                  onMouseEnter={() => setSel(i)} onClick={() => go(item)}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm ${
                    i === sel ? 'bg-brass-500/15 text-brass-300' : 'text-night-100'
                  }`}
                >
                  <span className="font-medium">{item.label}</span>
                  <span className="flex items-center gap-2 text-xs text-night-400">
                    {item.hint}
                    {i === sel && <CornerDownLeft className="h-3.5 w-3.5" />}
                  </span>
                </button>
              </React.Fragment>
            );
          })}
        </div>
        <div className="flex items-center gap-2 border-t border-night-600/60 px-4 py-2 text-[10px] text-night-400">
          <Command className="h-3 w-3" /> Navigate {BRAND.shortName}
        </div>
      </motion.div>
    </motion.div>
  );
}
