import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  UserPlus, IndianRupee, Search, Printer, Wallet, Smartphone, Banknote,
  Nfc, Check, Cake, Tag, Phone,
} from 'lucide-react';
import { Page, Card, Button, Modal, Badge, Empty, Avatar } from '../components/ui';
import { VirtualCard } from '../components/VirtualCard';
import { useClub } from '../lib/store';
import { useScan } from '../components/scan/ScanGateway';
import { useToast } from '../components/Toast';
import * as api from '../lib/api';
import { formatPaise } from '../lib/money';
import { fmtDateTime } from '../lib/time';
import type { CustomerFull } from '../lib/types';

const QUICK = [10000, 20000, 50000, 100000]; // paise

export function Counter() {
  const { customers, refresh, settings, pushActivity } = useClub();
  const { toast } = useToast();
  const [params] = useSearchParams();
  const [tab, setTab] = useState<'new' | 'recharge' | 'lookup'>('recharge');
  const [selected, setSelected] = useState<CustomerFull | null>(null);
  const [manualUid, setManualUid] = useState('');

  // deep link from "Register this card"
  useEffect(() => {
    const reg = params.get('register');
    if (reg) {
      setTab('new');
      setManualUid(reg.toUpperCase());
    }
  }, [params]);

  return (
    <Page title="Counter" subtitle="Front desk — issue cards, recharge wallets, help customers">
      {/* action tabs */}
      <div className="grid gap-3 sm:grid-cols-3">
        {([
          { id: 'new', label: 'New Customer + Issue Card', icon: <UserPlus className="h-5 w-5" /> },
          { id: 'recharge', label: 'Recharge', icon: <IndianRupee className="h-5 w-5" /> },
          { id: 'lookup', label: 'Customer Lookup', icon: <Search className="h-5 w-5" /> },
        ] as const).map((a) => (
          <motion.button
            key={a.id} whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }}
            onClick={() => setTab(a.id)}
            className={`surface flex items-center gap-3 p-4 text-left transition ${
              tab === a.id ? 'border-brass-500 shadow-glow-sm' : 'hover:border-night-500'
            }`}
          >
            <span className={`rounded-xl p-2.5 ${tab === a.id ? 'bg-brass-500/20 text-brass-400' : 'bg-night-700/60 text-night-300'}`}>
              {a.icon}
            </span>
            <span className="font-display text-base font-bold text-night-100">{a.label}</span>
          </motion.button>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div>
          {tab === 'new' && <NewCustomerFlow
            initialUid={manualUid} clearUid={() => setManualUid('')} onDone={async () => { await refresh(); }}
          />}
          {tab === 'recharge' && (
            <RechargePanel
              customers={customers}
              selected={selected}
              onSelect={setSelected}
              onDone={async () => { await refresh(); }}
            />
          )}
          {tab === 'lookup' && (
            <LookupPanel customers={customers} onSelect={setSelected} />
          )}
        </div>

        {/* right: live customer panel */}
        <div>
          {selected ? (
            <QuickPanel customer={selected} onAction={async () => { await refresh(); }} />
          ) : (
            <Card className="flex h-full flex-col items-center justify-center gap-3 py-16 text-center">
              <Nfc className="h-10 w-10 text-night-500" />
              <div className="font-display text-lg font-bold text-night-100">Waiting for a card tap</div>
              <p className="max-w-xs text-sm text-night-300">
                Tap or scan any card (or use Simulate Tap) to open the customer panel with balance and quick actions.
              </p>
            </Card>
          )}
        </div>
      </div>
    </Page>
  );
}

// ── new customer flow ─────────────────────────────────────────────────
function NewCustomerFlow({ initialUid, clearUid, onDone }: {
  initialUid: string; clearUid: () => void; onDone: () => Promise<void>;
}) {
  const { toast } = useToast();
  const { pushActivity } = useClub();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [uid, setUid] = useState(initialUid);
  const [amount, setAmount] = useState(50000);
  const [method, setMethod] = useState<'CASH' | 'UPI'>('CASH');
  const [created, setCreated] = useState<CustomerFull | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (initialUid) setUid(initialUid); }, [initialUid]);

  const valid = name.trim().length >= 2 && /^[+\d][\d\s-]{7,}$/.test(phone.trim()) && /^[A-Z0-9-]{6,}$/.test(uid.trim());

  const submit = async () => {
    setBusy(true);
    try {
      const cust = await api.createCustomer({ name: name.trim(), phone: phone.trim() });
      await api.issueCard(uid.trim().toUpperCase(), cust.id);
      const res = await api.topup({ customerId: cust.id, amountPaise: amount, method, staff: 'Ravi (Staff)' });
      await api.addAudit({
        actor: 'Ravi (Staff)', action: 'CUSTOMER_CREATED', entity: 'customers', entity_id: cust.id,
        after: { name: cust.name, uid: uid.trim().toUpperCase(), opening: amount },
      });
      pushActivity({ id: `nc-${cust.id}`, kind: 'TOPUP', message: `New member: ${cust.name} — card issued, ${formatPaise(amount)} loaded`, at: new Date().toISOString() });
      toast('success', `Welcome, ${cust.name}!`, `Card linked · ${formatPaise(res.balance)} loaded${res.bonus ? ` (+${formatPaise(res.bonus)} bonus)` : ''}`);
      setCreated({ ...cust, balance_paise: res.balance, card_uid: uid.trim().toUpperCase(), card_status: 'ACTIVE', card_id: null, tier: { id: 'bronze', name: 'Bronze', min_lifetime_spend_paise: 0, perks: '', color: '#CD7F32', sort_order: 1 } });
      setName(''); setPhone(''); setUid(''); clearUid();
      await onDone();
    } catch (e) {
      toast('error', 'Could not create customer', e instanceof Error ? e.message : 'error');
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    return (
      <Card className="space-y-4">
        <div className="flex items-center gap-2 text-success">
          <Check className="h-5 w-5" />
          <span className="font-display text-lg font-bold">Card issued &amp; wallet loaded</span>
        </div>
        <VirtualCard customer={created} />
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print receipt
          </Button>
          <Button variant="ghost" className="flex-1" onClick={() => setCreated(null)}>New customer</Button>
        </div>
        <Receipt customer={created} lines={[{ label: 'Opening recharge', amount: created.balance_paise }]} />
      </Card>
    );
  }

  return (
    <Card className="space-y-4">
      <h3 className="font-display text-lg font-bold text-night-100">New customer</h3>
      <div>
        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-night-300">Full name</label>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Rahul Sharma" className="w-full" />
      </div>
      <div>
        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-night-300">Phone</label>
        <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" className="w-full" />
      </div>
      <div>
        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-night-300">Card UID — scan or type</label>
        <input value={uid} onChange={(e) => setUid(e.target.value.toUpperCase())} placeholder="Tap card on reader…" className="w-full font-mono uppercase" />
        <p className="mt-1 text-[11px] text-night-400">Hand the blank card to the reader — its UID fills in automatically.</p>
      </div>
      <div>
        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-night-300">Opening amount</label>
        <div className="mb-2 flex flex-wrap gap-2">
          {QUICK.map((q) => (
            <button key={q} onClick={() => setAmount(q)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${amount === q ? 'bg-brass-500 text-baize-950' : 'bg-night-700 text-night-200 hover:bg-night-600'}`}
            >
              ₹{q / 100}
            </button>
          ))}
        </div>
        <input type="number" value={amount / 100} min={0}
          onChange={(e) => setAmount(Math.round(parseFloat(e.target.value || '0') * 100))} className="w-full" />
      </div>
      <div className="flex gap-2">
        {([['CASH', Banknote], ['UPI', Smartphone]] as const).map(([m, Icon]) => (
          <button key={m} onClick={() => setMethod(m)}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition ${
              method === m ? 'border-brass-500 bg-brass-500/10 text-brass-400' : 'border-night-600 text-night-300'
            }`}
          >
            <Icon className="h-4 w-4" /> {m}
          </button>
        ))}
      </div>
      <Button size="lg" className="w-full" disabled={!valid || busy} onClick={submit}>
        {busy ? 'Creating…' : 'Create wallet & issue card'}
      </Button>
      {!valid && <p className="text-center text-[11px] text-night-400">Enter a name, valid phone, and scan a card to continue.</p>}
    </Card>
  );
}

// ── recharge panel ────────────────────────────────────────────────────
function RechargePanel({ customers, selected, onSelect, onDone }: {
  customers: CustomerFull[]; selected: CustomerFull | null;
  onSelect: (c: CustomerFull | null) => void; onDone: () => Promise<void>;
}) {
  const { settings, bonusRules, pushActivity } = useClub();
  const { toast } = useToast();
  const [amount, setAmount] = useState(50000);
  const [method, setMethod] = useState<'CASH' | 'UPI'>('CASH');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ customer: CustomerFull; total: number; bonus: number } | null>(null);

  const rule = bonusRules.find((b) => b.active && b.min_recharge_paise <= amount);
  const bonus = rule ? rule.bonus_paise : 0;

  const recharge = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const res = await api.topup({ customerId: selected.id, amountPaise: amount, method, staff: 'Ravi (Staff)' });
      pushActivity({ id: `tr-${Date.now()}`, kind: 'TOPUP', message: `${selected.name} recharged ${formatPaise(amount)} (${method})`, at: new Date().toISOString() });
      toast('success', 'Wallet recharged', `${formatPaise(amount)} added${res.bonus ? ` + ${formatPaise(res.bonus)} bonus` : ''} · new balance ${formatPaise(res.balance)}`);
      setDone({ customer: selected, total: amount, bonus: res.bonus });
      await onDone();
    } catch (e) {
      toast('error', 'Recharge failed', e instanceof Error ? e.message : 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!selected) {
    return (
      <Card className="space-y-4">
        <h3 className="font-display text-lg font-bold text-night-100">Recharge</h3>
        <CustomerPicker customers={customers} onSelect={onSelect} placeholder="Search name or phone…" />
      </Card>
    );
  }

  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-lg font-bold text-night-100">Recharge — {selected.name}</h3>
        <Button variant="ghost" size="sm" onClick={() => onSelect(null)}>Change</Button>
      </div>
      <div className="rounded-xl bg-night-700/50 px-4 py-3 text-center">
        <div className="text-xs uppercase tracking-wider text-night-400">Current balance</div>
        <div className="stat-num text-2xl text-brass-400">{formatPaise(selected.balance_paise)}</div>
      </div>
      {done ? (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-success">
            <Check className="h-5 w-5" />
            <span className="font-display font-bold">Recharge complete</span>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => window.print()}><Printer className="h-4 w-4" /> Receipt</Button>
            <Button variant="ghost" className="flex-1" onClick={() => setDone(null)}>Again</Button>
          </div>
        </div>
      ) : (
        <>
          <div>
            <div className="mb-2 flex flex-wrap gap-2">
              {QUICK.map((q) => (
                <button key={q} onClick={() => setAmount(q)}
                  className={`rounded-full px-4 py-2 text-sm font-semibold transition ${amount === q ? 'bg-brass-500 text-baize-950' : 'bg-night-700 text-night-200 hover:bg-night-600'}`}
                >
                  ₹{q / 100}
                </button>
              ))}
            </div>
            <input type="number" value={amount / 100} min={0}
              onChange={(e) => setAmount(Math.round(parseFloat(e.target.value || '0') * 100))} className="w-full" />
          </div>
          {bonus > 0 && (
            <div className="rounded-xl border border-success/30 bg-success/10 px-4 py-2.5 text-center text-sm font-semibold text-success">
              Bonus applies: +{formatPaise(bonus)} free credit
            </div>
          )}
          <div className="flex gap-2">
            {([['CASH', Banknote], ['UPI', Smartphone]] as const).map(([m, Icon]) => (
              <button key={m} onClick={() => setMethod(m)}
                className={`flex flex-1 items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                  method === m ? 'border-brass-500 bg-brass-500/10 text-brass-400' : 'border-night-600 text-night-300'
                }`}
              >
                <Icon className="h-4 w-4" /> {m}
              </button>
            ))}
          </div>
          <Button size="lg" className="w-full" disabled={amount <= 0 || busy} onClick={recharge}>
            {busy ? 'Processing…' : `Charge ₹${amount / 100} (${method})`}
          </Button>
        </>
      )}
    </Card>
  );
}

// ── lookup ────────────────────────────────────────────────────────────
function LookupPanel({ customers, onSelect }: {
  customers: CustomerFull[]; onSelect: (c: CustomerFull) => void;
}) {
  const [q, setQ] = useState('');
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return customers.slice(0, 8);
    return customers.filter((c) => c.name.toLowerCase().includes(s) || c.phone.includes(s)).slice(0, 8);
  }, [customers, q]);

  return (
    <Card className="space-y-4">
      <h3 className="font-display text-lg font-bold text-night-100">Customer lookup</h3>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or phone…" className="w-full" />
      <div className="space-y-2">
        {filtered.map((c) => (
          <button key={c.id} onClick={() => onSelect(c)}
            className="surface flex w-full items-center gap-3 p-3 text-left transition hover:border-brass-500"
          >
            <Avatar name={c.name} size={36} />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-night-100">{c.name}</div>
              <div className="text-xs text-night-400">{c.phone}</div>
            </div>
            <div className="text-right">
              <div className="text-sm font-bold text-brass-400">{formatPaise(c.balance_paise)}</div>
              <Badge color={c.tier.color}>{c.tier.name}</Badge>
            </div>
          </button>
        ))}
        {filtered.length === 0 && <p className="py-6 text-center text-sm text-night-300">No customers match “{q}”.</p>}
      </div>
    </Card>
  );
}

function CustomerPicker({ customers, onSelect, placeholder }: {
  customers: CustomerFull[]; onSelect: (c: CustomerFull) => void; placeholder: string;
}) {
  const [q, setQ] = useState('');
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return customers.slice(0, 6);
    return customers.filter((c) => c.name.toLowerCase().includes(s) || c.phone.includes(s)).slice(0, 6);
  }, [customers, q]);

  return (
    <div className="space-y-2">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} className="w-full" />
      {filtered.map((c) => (
        <button key={c.id} onClick={() => onSelect(c)} className="surface flex w-full items-center gap-3 p-3 text-left transition hover:border-brass-500">
          <Avatar name={c.name} size={34} />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-night-100">{c.name}</div>
            <div className="text-xs text-night-400">{c.phone}</div>
          </div>
          <div className="text-sm font-bold text-brass-400">{formatPaise(c.balance_paise)}</div>
        </button>
      ))}
    </div>
  );
}

// ── quick panel (opens on scan / select) ──────────────────────────────
function QuickPanel({ customer, onAction }: { customer: CustomerFull; onAction: () => Promise<void> }) {
  const { sessions, tables } = useClub();
  const active = sessions.find((s) => s.customer_id === customer.id && s.status !== 'COMPLETED');
  return (
    <Card className="space-y-4">
      <VirtualCard customer={customer} small />
      <div className="grid grid-cols-2 gap-2 text-center">
        <div className="rounded-xl bg-night-700/50 px-3 py-2.5">
          <div className="text-[10px] uppercase tracking-wider text-night-400">Lifetime spend</div>
          <div className="stat-num text-lg text-night-100">{formatPaise(customer.lifetime_spend_paise)}</div>
        </div>
        <div className="rounded-xl bg-night-700/50 px-3 py-2.5">
          <div className="text-[10px] uppercase tracking-wider text-night-400">Status</div>
          <div className="mt-1">{active
            ? <Badge color="#fbbf24">Playing on {tables.find((t) => t.id === active.table_id)?.name}</Badge>
            : <Badge color="#34d399">Idle</Badge>}</div>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {customer.tags.map((t) => (
          <span key={t} className="flex items-center gap-1 rounded-full bg-night-700 px-2.5 py-1 text-[11px] text-night-200">
            <Tag className="h-3 w-3 text-brass-500" />{t}
          </span>
        ))}
        {customer.birthday && (
          <span className="flex items-center gap-1 rounded-full bg-brass-500/15 px-2.5 py-1 text-[11px] text-brass-300">
            <Cake className="h-3 w-3" />{new Date(customer.birthday).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })}
          </span>
        )}
      </div>
      <Button variant="outline" className="w-full" onClick={onAction}>Refresh balance</Button>
    </Card>
  );
}

function Receipt({ customer, lines }: { customer: CustomerFull; lines: { label: string; amount: number }[] }) {
  const { settings } = useClub();
  return (
    <div className="rounded-xl border border-dashed border-night-500 bg-night-800/60 p-4 font-mono text-xs text-night-200">
      <div className="mb-2 text-center">
        <div className="font-display text-sm font-bold">{settings?.club_name}</div>
        <div className="text-night-400">{fmtDateTime(new Date())}</div>
        <div className="text-night-400">{customer.name} · {customer.phone}</div>
      </div>
      {lines.map((l, i) => (
        <div key={i} className="flex justify-between border-t border-night-600/40 py-1">
          <span>{l.label}</span><span>{formatPaise(l.amount)}</span>
        </div>
      ))}
      <div className="mt-2 border-t border-night-500 pt-2 text-center text-night-400">{settings?.receipt_footer}</div>
    </div>
  );
}
