import React, { createContext, useCallback, useContext, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, XCircle, Nfc } from 'lucide-react';
import { formatPaise } from '../lib/money';
import { playSuccess, playError } from '../lib/sound';
import type { CustomerFull } from '../lib/types';

export type TapKind = 'success' | 'error';

export interface TapFeedback {
  kind: TapKind;
  title: string;
  customer?: CustomerFull | null;
  detail?: string;
  balancePaise?: number | null;
  sound?: boolean;
}

interface TapOverlayCtx {
  showTap: (f: TapFeedback) => void;
  muted: boolean;
  setMuted: (m: boolean) => void;
}

const Ctx = createContext<TapOverlayCtx | null>(null);

export function useTapOverlay(): TapOverlayCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useTapOverlay outside provider');
  return c;
}

export function TapOverlayProvider({ children }: { children: React.ReactNode }) {
  const [current, setCurrent] = useState<TapFeedback | null>(null);
  const [muted, setMuted] = useState(false);

  const showTap = useCallback((f: TapFeedback) => {
    setCurrent(f);
    if (f.sound !== false && !muted) {
      if (f.kind === 'success') playSuccess(); else playError();
    }
    window.setTimeout(() => setCurrent((c) => (c === f ? null : c)), f.kind === 'success' ? 2200 : 3000);
  }, [muted]);

  return (
    <Ctx.Provider value={{ showTap, muted, setMuted }}>
      {children}
      <AnimatePresence>
        {current && (
          <motion.div
            key="tap"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[90] flex items-center justify-center bg-baize-950/80 backdrop-blur-md"
            onClick={() => setCurrent(null)}
          >
            {/* ripple */}
            <motion.div
              className={`absolute rounded-full ${current.kind === 'success' ? 'bg-success/20' : 'bg-danger/20'}`}
              initial={{ width: 60, height: 60, opacity: 0.9 }}
              animate={{ width: 700, height: 700, opacity: 0 }}
              transition={{ duration: 1.1, ease: 'easeOut' }}
            />
            <motion.div
              initial={{ scale: 0.85, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 260, damping: 20 }}
              className="surface felt relative z-10 flex max-w-md flex-col items-center gap-3 px-10 py-9 text-center"
            >
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.08, type: 'spring', stiffness: 300, damping: 15 }}
              >
                {current.kind === 'success' ? (
                  <CheckCircle2 className="h-14 w-14 text-success" />
                ) : (
                  <XCircle className="h-14 w-14 text-danger" />
                )}
              </motion.div>
              <Nfc className="absolute right-5 top-5 h-5 w-5 text-night-400" />
              {current.customer && (
                <div className="flex flex-col items-center gap-1">
                  <span className="text-lg font-semibold text-night-100">{current.customer.name}</span>
                  <span
                    className="rounded-full px-3 py-0.5 text-xs font-bold uppercase tracking-wider"
                    style={{
                      background: `${current.customer.tier.color}22`,
                      color: current.customer.tier.color,
                      border: `1px solid ${current.customer.tier.color}55`,
                    }}
                  >
                    {current.customer.tier.name}
                  </span>
                </div>
              )}
              <div className="font-display text-xl font-bold text-night-100">{current.title}</div>
              {current.detail && <div className="text-sm text-night-300">{current.detail}</div>}
              {current.balancePaise != null && (
                <div className="stat-num mt-1 text-3xl text-brass-400">{formatPaise(current.balancePaise)}</div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </Ctx.Provider>
  );
}
