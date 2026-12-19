import { motion } from 'framer-motion';
import { Nfc } from 'lucide-react';
import type { CustomerFull } from '../lib/types';
import { formatPaise } from '../lib/money';

/** Beautiful virtual wallet card, gradient by loyalty tier. */
export function VirtualCard({ customer, small = false }: { customer: CustomerFull; small?: boolean }) {
  const gradients: Record<string, string> = {
    Bronze: 'linear-gradient(135deg,#5a3a1e 0%,#8a6d2f 50%,#3a2a12 100%)',
    Silver: 'linear-gradient(135deg,#3a4148 0%,#8b9aa6 50%,#2a3138 100%)',
    Gold: 'linear-gradient(135deg,#6b5216 0%,#c9a349 55%,#4a3a10 100%)',
    Platinum: 'linear-gradient(135deg,#2a3038 0%,#c7cfda 55%,#3a4250 100%)',
  };
  const masked = customer.card_uid
    ? customer.card_uid.split('-').map((p, i) => (i === 1 || i === 2 ? '••••' : p)).join(' ')
    : 'NO CARD';

  return (
    <motion.div
      whileHover={{ y: -4, rotateX: 2, rotateY: -2, scale: 1.015 }}
      transition={{ type: 'spring', stiffness: 260, damping: 18 }}
      className="relative overflow-hidden rounded-2xl p-5 shadow-card"
      style={{ background: gradients[customer.tier.name] || gradients.Bronze, aspectRatio: small ? undefined : '1.7' }}
    >
      <div className="absolute inset-0 opacity-20"
        style={{ backgroundImage: 'radial-gradient(circle at 80% 10%, rgba(255,255,255,0.5), transparent 40%)' }}
      />
      {/* chip */}
      <div className="absolute right-5 top-5 flex h-8 w-11 items-center justify-center rounded-md border border-black/20"
        style={{ background: 'linear-gradient(135deg,#e8d28a,#b69a4e)' }}
      >
        <div className="grid grid-cols-3 gap-px">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-1.5 w-1.5 rounded-[1px] bg-black/25" />)}
        </div>
      </div>

      <div className="relative flex h-full flex-col justify-between" style={{ minHeight: small ? 90 : 130 }}>
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/60">CueClub Member</div>
            <div className="mt-0.5 font-display text-lg font-bold text-white drop-shadow">{customer.name}</div>
          </div>
          <Nfc className="h-5 w-5 text-white/50" />
        </div>

        <div className="flex items-end justify-between">
          <div>
            <div className="font-mono text-sm tracking-widest text-white/85">{masked}</div>
            <div className="mt-0.5 text-[10px] font-bold uppercase tracking-wider"
              style={{ color: customer.tier.color === '#E5E4E2' ? '#e5e4e2' : '#f6e0ab' }}
            >
              {customer.tier.name} Member
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-white/60">Balance</div>
            <div className="stat-num text-2xl text-white drop-shadow">{formatPaise(customer.balance_paise)}</div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
