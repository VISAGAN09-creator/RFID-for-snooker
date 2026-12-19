import { motion } from 'framer-motion';
import { Nfc } from 'lucide-react';
import type { CustomerFull } from '../lib/types';
import { formatPaise } from '../lib/money';
import { BRAND } from '../lib/brand';

/** Virtual wallet card, with a solid tier surface. */
export function VirtualCard({ customer, small = false }: { customer: CustomerFull; small?: boolean }) {
  const surfaces: Record<string, string> = {
    Bronze: 'var(--color-card-bronze)',
    Silver: 'var(--color-card-silver)',
    Gold: 'var(--color-card-gold)',
    Platinum: 'var(--color-card-platinum)',
  };
  const masked = customer.card_uid
    ? customer.card_uid.split('-').map((p, i) => (i === 1 || i === 2 ? '••••' : p)).join(' ')
    : 'NO CARD';

  return (
    <motion.div
      whileHover={{ y: -4, rotateX: 2, rotateY: -2, scale: 1.015 }}
      transition={{ type: 'spring', stiffness: 260, damping: 18 }}
      className="relative overflow-hidden rounded-2xl p-5 shadow-card"
      style={{
        background: surfaces[customer.tier.name] || surfaces.Bronze,
        border: '1px solid color-mix(in oklab, var(--color-ivory) 18%, transparent)',
        aspectRatio: small ? undefined : '1.7',
      }}
    >
      {/* chip */}
      <div className="absolute right-5 top-5 flex h-8 w-11 items-center justify-center rounded-md border border-black/20"
        style={{ background: 'var(--color-brass-300)' }}
      >
        <div className="grid grid-cols-3 gap-px">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-1.5 w-1.5 rounded-[1px] bg-black/25" />)}
        </div>
      </div>

      <div className="relative flex h-full flex-col justify-between" style={{ minHeight: small ? 90 : 130 }}>
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[10px] font-bold   text-white/60">{BRAND.shortName} member</div>
            <div className="mt-0.5 font-display text-lg font-bold text-white drop-shadow">{customer.name}</div>
          </div>
          <Nfc className="h-5 w-5 text-white/50" />
        </div>

        <div className="flex items-end justify-between">
          <div>
            <div className="font-mono text-sm  text-white/85">{masked}</div>
            <div className="mt-0.5 text-[10px] font-bold  "
              style={{ color: 'var(--color-ivory)' }}
            >
              {customer.tier.name} Member
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px]   text-white/60">Balance</div>
            <div className="stat-num text-2xl text-white drop-shadow">{formatPaise(customer.balance_paise)}</div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
