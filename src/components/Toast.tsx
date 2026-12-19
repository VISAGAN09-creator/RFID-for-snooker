import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, XCircle, Info } from 'lucide-react';

export type ToastKind = 'success' | 'error' | 'info';
export interface Toast {
  id: number;
  kind: ToastKind;
  title: string;
  detail?: string;
  action?: { label: string; onClick: () => void };
}

interface ToastCtx {
  toast: (kind: ToastKind, title: string, detail?: string, action?: Toast['action']) => void;
}

const Ctx = createContext<ToastCtx | null>(null);

export function useToast(): ToastCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useToast outside provider');
  return c;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const toast = useCallback((kind: ToastKind, title: string, detail?: string, action?: Toast['action']) => {
    const id = nextId.current++;
    setToasts((t) => [...t, { id, kind, title, detail, action }].slice(-4));
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 6000 : 4200);
  }, []);

  return (
    <Ctx.Provider value={{ toast }}>
      {children}
      <div className="pointer-events-none fixed bottom-5 right-5 z-[95] flex w-90 max-w-[calc(100vw-2.5rem)] flex-col gap-2">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, x: 60, scale: 0.95 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 60, scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 320, damping: 26 }}
              className="pointer-events-auto flex items-start gap-3 rounded-xl border border-night-600 bg-night-800/95 p-4 shadow-card backdrop-blur"
            >
              {t.kind === 'success' && <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" />}
              {t.kind === 'error' && <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-danger" />}
              {t.kind === 'info' && <Info className="mt-0.5 h-5 w-5 shrink-0 text-info" />}
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-night-100">{t.title}</div>
                {t.detail && <div className="mt-0.5 text-xs text-night-300">{t.detail}</div>}
                {t.action && (
                  <button
                    onClick={() => { t.action!.onClick(); setToasts((x) => x.filter((y) => y.id !== t.id)); }}
                    className="mt-2 rounded-lg bg-brass-500/15 px-3 py-1 text-xs font-semibold text-brass-400 hover:bg-brass-500/25"
                  >
                    {t.action.label}
                  </button>
                )}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}
