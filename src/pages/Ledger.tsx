import { useEffect, useMemo, useState } from 'react';
import { Download, BookOpen } from 'lucide-react';
import { Page, Card, Badge, Button, Empty, Modal } from '../components/ui';
import { useClub } from '../lib/store';
import { useToast } from '../components/Toast';
import { formatPaise } from '../lib/money';
import { fmtDateTime } from '../lib/time';
import { toCsv, downloadCsv } from '../lib/csv';
import { apiRefund, apiAdjust } from '../lib/apiHelpers';
import type { TxnType, WalletTxn } from '../lib/types';

const TYPE_COLOR: Record<TxnType, string> = {
  TOPUP: '#34d399', BONUS: '#34d399', DEBIT: '#e0b64f',
  REFUND: '#60a5fa', ADJUSTMENT: '#fbbf24', TRANSFER: '#7b8fa3',
};

export function Ledger() {
  const { ledger, customers, ready, refresh } = useClub();
  const { toast } = useToast();
  const [q, setQ] = useState('');
  const [type, setType] = useState<'ALL' | TxnType>('ALL');
  const [method, setMethod] = useState('ALL');
  const [ownerOpen, setOwnerOpen] = useState<'refund' | 'adjust' | null>(null);
  const [reason, setReason] = useState('');
  const [amount, setAmount] = useState(100);
  const [target, setTarget] = useState('');

  const filtered = useMemo(() => {
    return ledger.filter((t) => {
      if (type !== 'ALL' && t.txn_type !== type) return false;
      if (method !== 'ALL' && t.method !== method) return false;
      if (q.trim()) {
        const c = customers.find((x) => x.id === t.customer_id);
        const s = q.trim().toLowerCase();
        if (!(c?.name.toLowerCase().includes(s) || t.description.toLowerCase().includes(s) || t.staff_name.toLowerCase().includes(s))) return false;
      }
      return true;
    });
  }, [ledger, customers, q, type, method]);

  const exportCsv = () => {
    const rows = filtered.map((t) => {
      const c = customers.find((x) => x.id === t.customer_id);
      return [t.created_at, c?.name ?? t.customer_id, t.txn_type, t.amount_paise / 100, t.method, t.description, t.staff_name, (t.balance_after_paise ?? 0) / 100];
    });
    downloadCsv(`cueclub-ledger-${new Date().toISOString().slice(0, 10)}.csv`,
      toCsv(['date', 'customer', 'type', 'amount_rupees', 'method', 'description', 'staff', 'balance_after_rupees'], rows));
    toast('success', 'Ledger exported');
  };

  if (!ready) return <div className="h-64 animate-pulse rounded-2xl bg-night-700/40" />;

  return (
    <Page
      title="Wallet & Ledger"
      subtitle="Append-only record of every rupee movement. Balances are derived from this ledger."
      actions={
        <>
          <Button variant="outline" onClick={() => setOwnerOpen('refund')}>Refund (owner)</Button>
          <Button variant="outline" onClick={() => setOwnerOpen('adjust')}>Adjustment (owner)</Button>
          <Button onClick={exportCsv}><Download className="h-4 w-4" /> CSV</Button>
        </>
      }
    >
      <div className="flex flex-wrap gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search customer, description, staff…" className="min-w-56 flex-1" />
        <select value={type} onChange={(e) => setType(e.target.value as TxnType | 'ALL')} className="w-36">
          <option value="ALL">All types</option>
          {(['TOPUP', 'BONUS', 'DEBIT', 'REFUND', 'ADJUSTMENT', 'TRANSFER'] as TxnType[]).map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <select value={method} onChange={(e) => setMethod(e.target.value)} className="w-32">
          <option value="ALL">All methods</option>
          {['CASH', 'UPI', 'WALLET', 'BONUS', 'SYSTEM'].map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
      </div>

      {filtered.length === 0 ? (
        <Empty icon={<BookOpen className="h-7 w-7" />} title="No transactions match" detail="Adjust the filters to see more of the ledger." />
      ) : (
        <Card padded={false} className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-night-600/60 text-left text-[10px] uppercase tracking-wider text-night-400">
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Customer</th>
                <th className="px-5 py-3">Type</th>
                <th className="px-5 py-3 text-right">Amount</th>
                <th className="px-5 py-3">Method</th>
                <th className="px-5 py-3">Description</th>
                <th className="px-5 py-3">Staff</th>
                <th className="px-5 py-3 text-right">Balance after</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-night-600/30">
              {filtered.slice(0, 150).map((t) => {
                const c = customers.find((x) => x.id === t.customer_id);
                const credit = t.txn_type === 'TOPUP' || t.txn_type === 'BONUS' || t.txn_type === 'REFUND';
                return (
                  <tr key={t.id} className="hover:bg-night-700/30">
                    <td className="whitespace-nowrap px-5 py-2.5 text-xs text-night-300">{fmtDateTime(t.created_at)}</td>
                    <td className="px-5 py-2.5 font-medium text-night-100">{c?.name ?? '—'}</td>
                    <td className="px-5 py-2.5"><Badge color={TYPE_COLOR[t.txn_type]}>{t.txn_type}</Badge></td>
                    <td className={`px-5 py-2.5 text-right font-bold ${credit ? 'text-success' : 'text-brass-400'}`}>
                      {credit ? '+' : '−'}{formatPaise(t.amount_paise)}
                    </td>
                    <td className="px-5 py-2.5 text-xs text-night-300">{t.method}</td>
                    <td className="px-5 py-2.5 text-xs text-night-300">{t.description}</td>
                    <td className="px-5 py-2.5 text-xs text-night-300">{t.staff_name}</td>
                    <td className="px-5 py-2.5 text-right text-xs text-night-200">{t.balance_after_paise != null ? formatPaise(t.balance_after_paise) : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      {/* Owner-only refund / adjustment modal — role gate is the OWNER pin (0000) */}
      {ownerOpen && (
        <Modal open onClose={() => setOwnerOpen(null)} title={ownerOpen === 'refund' ? 'Refund (owner only)' : 'Adjustment (owner only)'}>
          <OwnerAction
            kind={ownerOpen}
            reason={reason} setReason={setReason}
            amount={amount} setAmount={setAmount}
            target={target} setTarget={setTarget}
            customers={customers}
            onSubmit={async () => {
              if (!target || !reason.trim()) { toast('error', 'Customer and reason are required'); return; }
              try {
                if (ownerOpen === 'refund') await apiRefund({ customerId: target, amountPaise: Math.round(amount * 100), reason, staff: 'Meena (Owner)' });
                else await apiAdjust({ customerId: target, amountPaise: Math.round(amount * 100), reason, staff: 'Meena (Owner)' });
                toast('success', ownerOpen === 'refund' ? 'Refund recorded' : 'Adjustment recorded');
                setOwnerOpen(null); setReason(''); setTarget('');
                await refresh();
              } catch (e) {
                toast('error', 'Failed', e instanceof Error ? e.message : 'error');
              }
            }}
          />
        </Modal>
      )}
    </Page>
  );
}

function OwnerAction(p: {
  kind: 'refund' | 'adjust'; reason: string; setReason: (s: string) => void;
  amount: number; setAmount: (n: number) => void;
  target: string; setTarget: (s: string) => void;
  customers: { id: string; name: string }[];
  onSubmit: () => Promise<void>;
}) {
  return (
    <div className="space-y-3">
      <div>
        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-night-300">Customer</label>
        <select value={p.target} onChange={(e) => p.setTarget(e.target.value)} className="w-full">
          <option value="">Select customer…</option>
          {p.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      <div>
        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-night-300">
          Amount (₹){p.kind === 'adjust' && ' — use negative to deduct'}
        </label>
        <input type="number" value={p.amount} onChange={(e) => p.setAmount(parseFloat(e.target.value || '0'))} className="w-full" />
      </div>
      <div>
        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-night-300">Reason (required)</label>
        <textarea value={p.reason} onChange={(e) => p.setReason(e.target.value)} rows={2} className="w-full" placeholder="Why is this refund/adjustment being made?" />
      </div>
      <Button className="w-full" onClick={p.onSubmit}>Confirm as OWNER</Button>
    </div>
  );
}
