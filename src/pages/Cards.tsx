import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { CreditCard, ShieldOff, ShieldCheck, Repeat, Plus } from 'lucide-react';
import { Page, Card, Badge, Button, Empty, Modal } from '../components/ui';
import { useClub } from '../lib/store';
import { useToast } from '../components/Toast';
import * as api from '../lib/api';
import { fmtDate } from '../lib/time';
import type { Card as CardT, CardStatus } from '../lib/types';

const STATUS_COLOR: Record<CardStatus, string> = {
  ACTIVE: '#34d399', BLOCKED: '#f87171', LOST: '#fbbf24', REPLACED: '#7b8fa3',
};

export function Cards() {
  const { customers, ready, refresh } = useClub();
  const { toast } = useToast();
  const [cards, setCards] = useState<(CardT & { customer_name?: string | null })[] | null>(null);
  const [issueOpen, setIssueOpen] = useState(false);
  const [replaceCard, setReplaceCard] = useState<CardT | null>(null);

  const load = async () => {
    try {
      setCards(await api.fetchCards());
    } catch {
      toast('error', 'Could not load cards');
      setCards([]);
    }
  };

  useMemo(() => { if (ready && cards === null) void load(); }, [ready, cards]);

  const act = async (label: string, fn: () => Promise<void>) => {
    try {
      await fn();
      toast('success', label);
      await load();
      await refresh();
    } catch (e) {
      toast('error', `${label} failed`, e instanceof Error ? e.message : 'error');
    }
  };

  if (!ready || cards === null) return <div className="h-64 animate-pulse rounded-2xl bg-night-700/40" />;

  return (
    <Page
      title="Cards"
      subtitle={`${cards.length} RFID cards · MIFARE 13.56 MHz`}
      actions={<Button onClick={() => setIssueOpen(true)}><Plus className="h-4 w-4" /> Issue card</Button>}
    >
      {cards.length === 0 ? (
        <Empty icon={<CreditCard className="h-7 w-7" />} title="No cards issued yet" detail="Issue a card from the Counter or here." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {cards.map((c) => (
            <motion.div key={c.id} whileHover={{ y: -2 }} className="surface felt flex items-center gap-4 p-4">
              <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl`}
                style={{ background: `${STATUS_COLOR[c.status]}1c`, color: STATUS_COLOR[c.status] }}
              >
                <CreditCard className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-mono text-sm font-bold text-night-100">{c.uid}</div>
                <div className="text-xs text-night-400">{c.customer_name || 'Unassigned'} · issued {fmtDate(c.issued_at)}</div>
              </div>
              <div className="flex flex-col items-end gap-2">
                <Badge color={STATUS_COLOR[c.status]}>{c.status}</Badge>
                <div className="flex gap-1">
                  {c.status === 'ACTIVE' ? (
                    <button title="Block" onClick={() => act('Card blocked', () => api.setCardStatus(c.id, 'BLOCKED'))}
                      className="rounded-lg p-1.5 text-night-300 hover:bg-danger/20 hover:text-danger">
                      <ShieldOff className="h-4 w-4" />
                    </button>
                  ) : c.status === 'BLOCKED' ? (
                    <button title="Unblock" onClick={() => act('Card unblocked', () => api.setCardStatus(c.id, 'ACTIVE'))}
                      className="rounded-lg p-1.5 text-night-300 hover:bg-success/20 hover:text-success">
                      <ShieldCheck className="h-4 w-4" />
                    </button>
                  ) : null}
                  {c.status !== 'REPLACED' && (
                    <button title="Replace (moves balance)" onClick={() => setReplaceCard(c)}
                      className="rounded-lg p-1.5 text-night-300 hover:bg-brass-500/20 hover:text-brass-400">
                      <Repeat className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      <IssueModal open={issueOpen} onClose={() => setIssueOpen(false)} onDone={async () => { await load(); await refresh(); }} />
      <ReplaceModal card={replaceCard} onClose={() => setReplaceCard(null)} onDone={async () => { await load(); await refresh(); }} />
    </Page>
  );
}

function IssueModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => Promise<void> }) {
  const { customers } = useClub();
  const { toast } = useToast();
  const [uid, setUid] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      await api.issueCard(uid.trim().toUpperCase(), customerId || null);
      toast('success', 'Card issued');
      setUid(''); setCustomerId('');
      await onDone();
      onClose();
    } catch (e) {
      toast('error', 'Could not issue card', e instanceof Error ? e.message : 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Issue a card">
      <div className="space-y-3">
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-night-300">Card UID</label>
          <input value={uid} onChange={(e) => setUid(e.target.value.toUpperCase())} placeholder="Tap blank card…" className="w-full font-mono uppercase" />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-night-300">Link to customer (optional)</label>
          <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="w-full">
            <option value="">Unassigned</option>
            {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <Button className="w-full" disabled={!uid.trim() || busy} onClick={submit}>{busy ? 'Issuing…' : 'Issue card'}</Button>
      </div>
    </Modal>
  );
}

function ReplaceModal({ card, onClose, onDone }: {
  card: CardT | null; onClose: () => void; onDone: () => Promise<void>;
}) {
  const { toast } = useToast();
  const [uid, setUid] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!card) return;
    setBusy(true);
    try {
      await api.replaceCard(card.id, uid.trim().toUpperCase(), 'Ravi (Staff)');
      toast('success', 'Card replaced', 'Balance and ownership moved to the new UID.');
      setUid('');
      await onDone();
      onClose();
    } catch (e) {
      toast('error', 'Replace failed', e instanceof Error ? e.message : 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={!!card} onClose={onClose} title="Replace card">
      <p className="mb-3 text-sm text-night-300">
        This atomically moves the customer link to a new card and marks the old one REPLACED, with an audit entry.
      </p>
      <input value={uid} onChange={(e) => setUid(e.target.value.toUpperCase())} placeholder="Scan the NEW card…" className="w-full font-mono uppercase" />
      <Button className="mt-3 w-full" disabled={!uid.trim() || busy} onClick={submit}>{busy ? 'Replacing…' : 'Replace card'}</Button>
    </Modal>
  );
}
