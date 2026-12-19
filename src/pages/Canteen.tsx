import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Coffee, ShoppingCart, Banknote, Smartphone, Wallet } from 'lucide-react';
import { Page, Card, Button, Badge, Empty, Avatar } from '../components/ui';
import { useClub } from '../lib/store';
import { useToast } from '../components/Toast';
import * as api from '../lib/api';
import { formatPaise } from '../lib/money';
import { fmtTime } from '../lib/time';
import type { Product } from '../lib/types';

export function Canteen() {
  const { products, customers, sessions, tables, ready, refresh } = useClub();
  const { toast } = useToast();
  const [cart, setCart] = useState<Record<string, number>>({});
  const [method, setMethod] = useState<'WALLET' | 'CASH' | 'UPI'>('WALLET');
  const [customerId, setCustomerId] = useState('');
  const [busy, setBusy] = useState(false);

  const activeByCustomer = useMemo(() => {
    const m = new Map<string, string>();
    sessions.filter((s) => s.status !== 'COMPLETED').forEach((s) => m.set(s.customer_id, s.table_id));
    return m;
  }, [sessions]);

  const cartItems = Object.entries(cart).filter(([, q]) => q > 0);
  const total = cartItems.reduce((a, [pid, q]) => a + (products.find((p) => p.id === pid)?.price_paise ?? 0) * q, 0);
  const customer = customers.find((c) => c.id === customerId);
  const activeSession = customer ? activeByCustomer.get(customer.id) : undefined;

  const add = (p: Product) => setCart((c) => ({ ...c, [p.id]: (c[p.id] || 0) + 1 }));

  const checkout = async () => {
    if (cartItems.length === 0) return;
    if (method === 'WALLET' && !customer) { toast('error', 'Pick a customer', 'Wallet sales need a customer.'); return; }
    if (method === 'WALLET' && customer && customer.balance_paise < total) {
      toast('error', 'Insufficient balance', `${customer.name} has ${formatPaise(customer.balance_paise)}.`);
      return;
    }
    setBusy(true);
    try {
      for (const [pid, qty] of cartItems) {
        const p = products.find((x) => x.id === pid)!;
        await api.recordSale({
          productId: pid,
          customerId: method === 'WALLET' ? customer!.id : null,
          sessionId: method === 'WALLET' && activeSession ? activeSession : null,
          qty, unitPricePaise: p.price_paise, method, staff: 'Ravi (Staff)',
        });
      }
      toast('success', 'Sale recorded', `${formatPaise(total)} via ${method}`);
      setCart({});
      await refresh();
    } catch (e) {
      toast('error', 'Sale failed', e instanceof Error ? e.message : 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!ready) return <div className="h-64 animate-pulse rounded-2xl bg-night-700/40" />;

  return (
    <Page title="Canteen" subtitle="Charge snacks and drinks to a wallet or sell for cash / UPI">
      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <div>
          {products.length === 0 ? (
            <Empty icon={<Coffee className="h-7 w-7" />} title="No products yet" detail="Add products to the catalogue to start selling." />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {products.map((p) => (
                <motion.button
                  key={p.id} whileHover={{ y: -3 }} whileTap={{ scale: 0.97 }}
                  onClick={() => add(p)}
                  className="surface felt flex flex-col items-center gap-1 p-4 text-center transition hover:border-brass-500"
                >
                  <span className="text-3xl">{p.emoji}</span>
                  <span className="font-display text-sm font-bold text-night-100">{p.name}</span>
                  <span className="text-xs font-bold text-brass-400">{formatPaise(p.price_paise)}</span>
                  <Badge color={p.available ? '#34d399' : '#f87171'}>{p.available ? 'Available' : 'Sold out'}</Badge>
                  {cart[p.id] ? <span className="mt-1 rounded-full bg-brass-500 px-2 py-0.5 text-[11px] font-bold text-baize-950">×{cart[p.id]} in tray</span> : null}
                </motion.button>
              ))}
            </div>
          )}
        </div>

        <Card className="space-y-4 self-start">
          <h3 className="flex items-center gap-2 font-display text-lg font-bold text-night-100">
            <ShoppingCart className="h-5 w-5 text-brass-400" /> Tray
          </h3>
          {cartItems.length === 0 ? (
            <p className="text-sm text-night-300">Tap products to add them.</p>
          ) : (
            <ul className="space-y-1.5">
              {cartItems.map(([pid, q]) => {
                const p = products.find((x) => x.id === pid)!;
                return (
                  <li key={pid} className="flex items-center justify-between text-sm">
                    <span className="text-night-100">{p.emoji} {p.name} ×{q}</span>
                    <span className="flex items-center gap-2">
                      <span className="font-bold text-brass-400">{formatPaise(p.price_paise * q)}</span>
                      <button onClick={() => setCart((c) => ({ ...c, [pid]: Math.max(0, (c[pid] || 0) - 1) }))}
                        className="rounded px-1.5 text-night-400 hover:bg-danger/20 hover:text-danger">−</button>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="border-t border-night-600 pt-3">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-night-300">Payment method</label>
            <div className="flex gap-2">
              {([['WALLET', Wallet], ['CASH', Banknote], ['UPI', Smartphone]] as const).map(([m, Icon]) => (
                <button key={m} onClick={() => setMethod(m)}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-xs font-semibold transition ${
                    method === m ? 'border-brass-500 bg-brass-500/10 text-brass-400' : 'border-night-600 text-night-300'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" /> {m}
                </button>
              ))}
            </div>
          </div>

          {method === 'WALLET' && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-night-300">Charge to customer</label>
              <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="w-full">
                <option value="">Pick customer…</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} — {formatPaise(c.balance_paise)}{activeByCustomer.has(c.id) ? ' (playing)' : ''}
                  </option>
                ))}
              </select>
              {customer && activeSession && (
                <p className="mt-1 text-[11px] text-info">Tied to their session on {tables.find((t) => t.id === activeSession)?.name}</p>
              )}
            </div>
          )}

          <div className="flex items-center justify-between border-t border-night-600 pt-3">
            <span className="text-sm text-night-300">Total</span>
            <span className="stat-num text-2xl text-brass-400">{formatPaise(total)}</span>
          </div>
          <Button size="lg" className="w-full" disabled={cartItems.length === 0 || busy} onClick={checkout}>
            {busy ? 'Recording…' : `Charge ${formatPaise(total)}`}
          </Button>
        </Card>
      </div>
    </Page>
  );
}
