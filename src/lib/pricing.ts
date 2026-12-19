export type BillingMode = 'FIXED_SLOT' | 'PER_MINUTE';

export interface PricingConfig {
  mode: BillingMode;
  perMinutePaise: number;
  slotMinutes: number;
  slotPricePaise: number;
  minChargeMinutes: number;
  roundingMinutes: number;
}

export const DEFAULT_PRICING: PricingConfig = {
  mode: 'PER_MINUTE',
  perMinutePaise: 500,
  slotMinutes: 60,
  slotPricePaise: 30000,
  minChargeMinutes: 15,
  roundingMinutes: 5,
};

/**
 * Bill calculation. Pure function mirroring the server RPC so the UI can show a live
 * running bill that matches what the database will finally charge.
 */
export function calcCharge(
  elapsedMinutes: number,
  cfg: PricingConfig,
): { minutes: number; chargePaise: number; slots: number } {
  if (cfg.mode === 'FIXED_SLOT') {
    const slotLen = Math.max(1, cfg.slotMinutes);
    const slots = Math.max(1, Math.ceil(elapsedMinutes / slotLen));
    return { minutes: slots * slotLen, chargePaise: slots * cfg.slotPricePaise, slots };
  }

  let minutes = Math.max(0, Math.ceil(elapsedMinutes));
  minutes = Math.max(minutes, Math.max(0, cfg.minChargeMinutes));
  const r = Math.max(1, cfg.roundingMinutes);
  minutes = Math.ceil(minutes / r) * r;
  return { minutes, chargePaise: minutes * cfg.perMinutePaise, slots: 0 };
}

/** Charge that fits inside the wallet: never exceeds balance, never negative. */
export function capCharge(chargePaise: number, balancePaise: number): number {
  return Math.max(0, Math.min(chargePaise, balancePaise));
}

/** Per-minute rate in paise, derived from config. */
export function perMinuteRate(cfg: PricingConfig): number {
  return cfg.mode === 'FIXED_SLOT' ? Math.ceil(cfg.slotPricePaise / Math.max(1, cfg.slotMinutes)) : cfg.perMinutePaise;
}
