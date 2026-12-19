import React from 'react';
import { motion } from 'framer-motion';
import { X, Inbox } from 'lucide-react';

export function Page({ title, subtitle, actions, children }: {
  title: string; subtitle?: string; actions?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-night-100 sm:text-3xl">{title}</h1>
          {subtitle && <p className="mt-0.5 text-sm text-night-300">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}

export function Card({ children, className = '', padded = true }: {
  children: React.ReactNode; className?: string; padded?: boolean;
}) {
  return <div className={`surface felt ${padded ? 'p-5' : ''} ${className}`}>{children}</div>;
}

export function Button({ children, variant = 'primary', size = 'md', className = '', ...rest }: {
  children: React.ReactNode;
  variant?: 'primary' | 'ghost' | 'danger' | 'success' | 'outline';
  size?: 'sm' | 'md' | 'lg';
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onAnimationStart' | 'onDragStart' | 'onDragEnd' | 'onDrag'>) {
  const variants: Record<string, string> = {
    primary: 'bg-brass-500 text-baize-950 hover:bg-brass-400 font-semibold shadow-glow-sm',
    ghost: 'bg-night-700/60 text-night-100 hover:bg-night-600',
    danger: 'bg-danger/90 text-white hover:bg-danger font-semibold',
    success: 'bg-success/90 text-baize-950 hover:bg-success font-semibold',
    outline: 'border border-night-500 text-night-100 hover:border-brass-500 hover:text-brass-400',
  };
  const sizes: Record<string, string> = {
    sm: 'px-3 py-1.5 text-xs rounded-lg',
    md: 'px-4 py-2 text-sm rounded-xl',
    lg: 'px-6 py-3.5 text-base rounded-xl font-display font-bold',
  };
  return (
    <motion.button whileHover={{ y: -1 }} whileTap={{ scale: 0.97 }}
      className={`inline-flex items-center justify-center gap-2 transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${variants[variant]} ${sizes[size]} ${className}`}
      {...rest}
    >
      {children}
    </motion.button>
  );
}

export function Badge({ children, color, className = '' }: {
  children: React.ReactNode; color?: string; className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${className}`}
      style={color ? {
        background: `color-mix(in oklab, ${color} 12%, transparent)`,
        color,
        border: `1px solid color-mix(in oklab, ${color} 28%, transparent)`,
      } : undefined}
    >
      {children}
    </span>
  );
}

export function Modal({ open, onClose, title, children, wide = false }: {
  open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean;
}) {
  if (!open) return null;
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-[85] flex items-end justify-center bg-baize-950/70 backdrop-blur-sm sm:items-center sm:p-6"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 60, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 60, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 28 }}
        onClick={(e) => e.stopPropagation()}
        className={`surface felt max-h-[90vh] w-full overflow-y-auto p-6 ${wide ? 'max-w-3xl' : 'max-w-lg'}`}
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

export function Drawer({ open, onClose, title, children }: {
  open: boolean; onClose: () => void; title: string; children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-[85] bg-baize-950/60 backdrop-blur-sm" onClick={onClose}
    >
      <motion.aside
        initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
        onClick={(e) => e.stopPropagation()}
        className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col border-l border-night-600 bg-night-900 shadow-card"
      >
        <div className="flex items-center justify-between border-b border-night-600/60 p-5">
          <h3 className="font-display text-lg font-bold text-night-100">{title}</h3>
          <button onClick={onClose} className="rounded-lg p-1.5 text-night-300 hover:bg-night-700 hover:text-night-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </motion.aside>
    </motion.div>
  );
}

export function Empty({ icon, title, detail, action }: {
  icon?: React.ReactNode; title: string; detail?: string; action?: React.ReactNode;
}) {
  return (
    <div className="surface flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      <div className="rounded-2xl bg-night-700/50 p-4 text-night-300">
        {icon || <Inbox className="h-7 w-7" />}
      </div>
      <div className="font-display text-lg font-semibold text-night-100">{title}</div>
      {detail && <div className="max-w-sm text-sm text-night-300">{detail}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      className={`animate-shimmer rounded-xl bg-night-700/40 ${className}`}
      style={{
        backgroundImage: 'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.05) 50%, rgba(255,255,255,0) 100%)',
        backgroundSize: '200% 100%',
      }}
    />
  );
}

/** Animated counting number for stats. */
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const [display, setDisplay] = React.useState(value);
  const prev = React.useRef(value);
  React.useEffect(() => {
    const from = prev.current;
    prev.current = value;
    if (from === value) return;
    const start = performance.now();
    const dur = 600;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(from + (value - from) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span className="tabular-nums">{format(display)}</span>;
}

export function Avatar({ name, size = 40, color }: { name: string; size?: number; color?: string }) {
  const initials = name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  const hues = [
    'var(--color-baize-500)',
    'var(--color-brass-700)',
    'var(--color-night-500)',
    'var(--color-baize-400)',
    'var(--color-brass-600)',
  ];
  const h = hues[name.length % hues.length];
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-full font-display font-bold"
      style={{
        width: size, height: size, fontSize: size * 0.38,
        background: color ?? h,
        color: 'var(--color-brass-100)',
        border: '1px solid color-mix(in oklab, var(--color-brass-400) 30%, transparent)',
      }}
    >
      {initials}
    </div>
  );
}
