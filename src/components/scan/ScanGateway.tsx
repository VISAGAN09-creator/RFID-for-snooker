import React, { createContext, useCallback, useContext, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { X, Zap } from 'lucide-react';
import { useClub } from '../../lib/store';
import { useTapOverlay } from '../TapOverlay';
import { useToast } from '../Toast';
import { useScanListener } from '../../lib/useScanListener';
import * as api from '../../lib/api';
import type { CustomerFull } from '../../lib/types';

interface ScanCtx {
  handleScan: (uid: string) => void;
  /** modal: pick a free table to start a session */
  pendingStart: CustomerFull | null;
  setPendingStart: (c: CustomerFull | null) => void;
}

const Ctx = createContext<ScanCtx | null>(null);

export function useScan(): ScanCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useScan outside provider');
  return c;
}

export function ScanGateway({ children }: { children: React.ReactNode }) {
  const { customers, tables, sessions, settings, refresh, pushActivity } = useClub();
  const { showTap } = useTapOverlay();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [pendingStart, setPendingStart] = useState<CustomerFull | null>(null);
  const [stopCandidate, setStopCandidate] = useState<{ customer: CustomerFull; sessionId: string } | null>(null);
  const [unknownUid, setUnknownUid] = useState<string | null>(null);

  const staff = 'Ravi (Staff)';

  const handleScan = useCallback((uid: string) => {
    const card = ((): { id: string; status: string; customer_id: string | null } | null => {
      // cards are not directly in store; find via customers first
      const c = customers.find((x) => x.card_uid === uid);
      if (c) return { id: c.card_id!, status: c.card_status!, customer_id: c.id };
      return null;
    })();

    const now = new Date().toISOString();

    if (!card) {
      // Could be a blocked/lost card issued to nobody in the loaded list, or truly unknown.
      pushActivity({ id: `tap-${now}`, kind: 'ALERT', message: `Unknown card tapped: ${uid}`, at: now });
      showTap({
        kind: 'error',
        title: 'Card not recognised',
        detail: `UID ${uid} is not registered. Issue it to a customer from the Counter or Cards screen.`,
        sound: true,
      });
      setUnknownUid(uid);
      return;
    }

    if (card.status !== 'ACTIVE') {
      pushActivity({ id: `tap-${now}`, kind: 'ALERT', message: `Blocked card tapped: ${uid}`, at: now });
      showTap({ kind: 'error', title: `Card ${card.status.toLowerCase()}`, detail: `This card is ${card.status}. It cannot start sessions. Staff can replace it from the Cards screen.` });
      return;
    }

    const customer = customers.find((c) => c.id === card.customer_id) || null;
    if (!customer) {
      showTap({ kind: 'error', title: 'Card not linked', detail: 'This card has no customer assigned. Register it from the Counter.' });
      return;
    }

    const activeSession = sessions.find((s) => s.customer_id === customer.id && s.status === 'ACTIVE' && s.game_type === 'SNOOKER');
    if (activeSession) {
      setStopCandidate({ customer, sessionId: activeSession.id });
      return;
    }

    if (customer.balance_paise < (settings?.per_minute_paise ?? 500) * (settings?.min_charge_minutes ?? 15)) {
      showTap({
        kind: 'error',
        title: 'Balance too low',
        customer,
        detail: `Minimum charge is ₹${((settings?.per_minute_paise ?? 500) * (settings?.min_charge_minutes ?? 15)) / 100}. Recharge first.`,
        balancePaise: customer.balance_paise,
      });
      return;
    }

    // No active session → offer table choice
    setPendingStart(customer);
    showTap({ kind: 'success', title: 'Welcome back!', customer, balancePaise: customer.balance_paise, sound: true });
  }, [customers, sessions, settings, showTap, pushActivity]);

  // Global keyboard-wedge RFID listener — works from any screen.
  useScanListener(handleScan);

  const startOnTable = useCallback(async (tableId: string) => {
    const customer = pendingStart;
    setPendingStart(null);
    if (!customer || !customer.card_id) return;
    try {
      await api.startSession({ customerId: customer.id, cardId: customer.card_id, tableId, staff });
      pushActivity({ id: `ss-${Date.now()}`, kind: 'SESSION_START', message: `${customer.name} started on ${tables.find((t) => t.id === tableId)?.name}`, at: new Date().toISOString() });
      toast('success', 'Session started', `${customer.name} is playing.`);
      await refresh();
      navigate('/');
    } catch (e) {
      showTap({ kind: 'error', title: 'Could not start', detail: friendlyError(e) });
    }
  }, [pendingStart, tables, refresh, toast, navigate, showTap, pushActivity]);

  const stopFor = useCallback(async () => {
    if (!stopCandidate) return;
    const { customer, sessionId } = stopCandidate;
    setStopCandidate(null);
    try {
      const res = await api.stopSession(sessionId, staff);
      pushActivity({ id: `sp-${Date.now()}`, kind: 'SESSION_STOP', message: `${customer.name} finished. ₹${(res.charge / 100).toFixed(0)} charged`, at: new Date().toISOString() });
      toast('success', 'Session complete', `${res.minutes} min · ₹${(res.charge / 100).toFixed(0)} · balance ₹${(res.balance / 100).toFixed(0)}`);
      await refresh();
    } catch (e) {
      toast('error', 'Stop failed', friendlyError(e));
    }
  }, [stopCandidate, refresh, toast, pushActivity]);

  return (
    <Ctx.Provider value={{ handleScan, pendingStart, setPendingStart }}>
      {children}

      {/* Pick-a-table modal */}
      <AnimatePresence>
        {pendingStart && (
          <Modal onClose={() => setPendingStart(null)} title={`Start session for ${pendingStart.name}`}>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {tables.filter((t) => t.status === 'FREE').map((t) => (
                <button
                  key={t.id}
                  onClick={() => void startOnTable(t.id)}
                  className="surface felt flex flex-col items-center gap-2 p-5 transition hover:border-brass-500 hover:shadow-glow-sm"
                >
                  <MiniTable />
                  <span className="font-display text-lg font-bold text-night-100">{t.name}</span>
                  <span className="text-xs text-night-300">Tap to start</span>
                </button>
              ))}
              {tables.every((t) => t.status !== 'FREE') && (
                <p className="col-span-full py-6 text-center text-sm text-night-300">All tables are busy right now.</p>
              )}
            </div>
          </Modal>
        )}
      </AnimatePresence>

      {/* Stop/extend modal */}
      <AnimatePresence>
        {stopCandidate && (
          <Modal onClose={() => setStopCandidate(null)} title={`${stopCandidate.customer.name} is playing`}>
            <p className="mb-5 text-sm text-night-300">This card has an active snooker session. What would you like to do?</p>
            <div className="flex gap-3">
              <button
                onClick={() => void stopFor()}
                className="flex-1 rounded-xl bg-danger/90 px-4 py-4 font-display text-lg font-bold text-white hover:bg-danger"
              >
                Stop &amp; bill
              </button>
              <button
                onClick={() => { navigate('/'); setStopCandidate(null); }}
                className="flex-1 rounded-xl border border-brass-500/50 bg-brass-500/10 px-4 py-4 font-display text-lg font-bold text-brass-400 hover:bg-brass-500/20"
              >
                View on floor
              </button>
            </div>
          </Modal>
        )}
      </AnimatePresence>

      {/* Unknown card → register shortcut */}
      <AnimatePresence>
        {unknownUid && (
          <Modal onClose={() => setUnknownUid(null)} title="Unknown card">
            <p className="text-sm text-night-300">
              UID <span className="font-mono text-brass-400">{unknownUid}</span> is not in the system. Register this card for a
              customer from the Counter, or issue it fresh.
            </p>
            <div className="mt-5 flex gap-3">
              <button
                onClick={() => { navigate('/counter?register=' + encodeURIComponent(unknownUid)); setUnknownUid(null); }}
                className="flex-1 rounded-xl bg-brass-500 px-4 py-3 font-semibold text-baize-950 hover:bg-brass-400"
              >
                Register this card
              </button>
              <button onClick={() => setUnknownUid(null)} className="rounded-xl border border-night-600 px-4 py-3 text-night-200 hover:bg-night-700">
                Later
              </button>
            </div>
          </Modal>
        )}
      </AnimatePresence>
    </Ctx.Provider>
  );
}

function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-[92] flex items-end justify-center bg-baize-950/70 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="surface felt w-full max-w-lg p-6"
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-xl font-bold text-night-100">{title}</h3>
          <button onClick={onClose} className="rounded-lg p-1.5 text-night-300 hover:bg-night-700 hover:text-night-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </motion.div>
    </motion.div>
  );
}

function MiniTable() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 60 32" className="h-10 w-16">
      <rect x="1" y="1" width="58" height="30" rx="4" fill="var(--color-baize-700)" stroke="var(--color-brass-500)" strokeWidth="1.5" />
      <circle cx="30" cy="16" r="3" fill="var(--color-brass-400)" />
    </svg>
  );
}

export function friendlyError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (msg.includes('INSUFFICIENT_BALANCE')) return 'Not enough balance in the wallet. Recharge first.';
  if (msg.includes('CARD_BUSY')) return 'This card already has an active session.';
  if (msg.includes('TABLE_NOT_FREE')) return 'That table is no longer free.';
  if (msg.includes('CARD_BLOCKED')) return 'This card is blocked.';
  if (msg.includes('LOW_BALANCE')) return 'Balance is below the minimum charge.';
  if (msg.includes('duplicate key')) return 'That card UID is already issued.';
  return msg.replace(/^.*?Error:\s*/, '').slice(0, 160) || 'Something went wrong.';
}
