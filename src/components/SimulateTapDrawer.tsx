import { useState } from 'react';
import { Nfc, X, MousePointerClick } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useClub } from '../lib/store';
import { useScan } from './scan/ScanGateway';
import { Button } from './ui';

/**
 * Dev drawer: simulates RFID taps for demo/testing (no hardware needed).
 * Lists seeded demo cards and accepts a manual UID (matches a real keyboard-wedge reader).
 */
export function SimulateTapDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { customers } = useClub();
  const { handleScan } = useScan();
  const [manual, setManual] = useState('');

  const fire = (uid: string) => {
    handleScan(uid.trim().toUpperCase());
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-[86] bg-baize-950/60 backdrop-blur-sm" onClick={onClose}>
          <motion.aside
            initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="absolute right-0 top-0 flex h-full w-full max-w-sm flex-col border-l border-night-600 bg-night-900"
          >
            <div className="flex items-center justify-between border-b border-night-600/60 p-5">
              <div className="flex items-center gap-2">
                <Nfc className="h-5 w-5 text-brass-400" />
                <h3 className="font-display text-lg font-bold text-night-100">Simulate Tap</h3>
              </div>
              <button onClick={onClose} className="rounded-lg p-1.5 text-night-300 hover:bg-night-700 hover:text-night-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              <p className="mb-4 text-xs leading-relaxed text-night-300">
                With a real USB reader, tap a card anywhere in the app — the reader types the UID and the
                app reacts. Here you can click a demo card instead, or paste a UID below.
              </p>

              <div className="mb-5">
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-night-300">Manual UID</label>
                <div className="flex gap-2">
                  <input
                    value={manual}
                    onChange={(e) => setManual(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && manual.trim()) { fire(manual); setManual(''); } }}
                    placeholder="CUE-XXXX-XXXX"
                    className="flex-1 font-mono uppercase"
                  />
                  <Button onClick={() => { if (manual.trim()) { fire(manual); setManual(''); } }}>
                    <MousePointerClick className="h-4 w-4" /> Tap
                  </Button>
                </div>
              </div>

              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-night-300">Demo cards</div>
              <div className="flex flex-col gap-2">
                {customers.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => fire(c.card_uid || '')}
                    className="surface flex items-center justify-between p-3 text-left transition hover:border-brass-500"
                  >
                    <div>
                      <div className="text-sm font-semibold text-night-100">{c.name}</div>
                      <div className="font-mono text-[11px] text-night-400">{c.card_uid}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-bold text-brass-400">{(c.balance_paise / 100).toFixed(0)}</div>
                      <div className="text-[10px] uppercase tracking-wide text-night-400">{c.tier.name}</div>
                    </div>
                  </button>
                ))}
              </div>

              <div className="mt-4 flex flex-col gap-2">
                {['CUE-0000-0001', 'CUE-BLOCKED-01', 'CUE-XXXX-UNKNOWN'].map((uid) => (
                  <button
                    key={uid}
                    onClick={() => fire(uid)}
                    className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-left font-mono text-xs text-danger hover:bg-danger/20"
                  >
                    {uid} — {uid.includes('BLOCKED') ? 'blocked card' : uid.includes('UNKNOWN') ? 'unknown card' : 'unregistered card'}
                  </button>
                ))}
              </div>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
