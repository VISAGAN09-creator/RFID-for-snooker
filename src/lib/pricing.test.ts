import { calcCharge, capCharge, perMinuteRate, DEFAULT_PRICING } from './pricing';
import { formatPaise, rupeesToPaise, paiseToRupees } from './money';

let failed = 0;
function eq(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) {
    failed++;
    console.error(`FAIL ${name}: expected ${e}, got ${a}`);
  } else {
    console.log(`ok   ${name}`);
  }
}

// ── PER_MINUTE ─────────────────────────────────────────────
const pm = DEFAULT_PRICING; // ₹5/min, min 15, round to 5

eq('per-minute: 0 min bills minimum (15 min)', calcCharge(0, pm), { minutes: 15, chargePaise: 7500, slots: 0 });
eq('per-minute: 12 min bills minimum', calcCharge(12, pm), { minutes: 15, chargePaise: 7500, slots: 0 });
eq('per-minute: 15 min exact', calcCharge(15, pm), { minutes: 15, chargePaise: 7500, slots: 0 });
eq('per-minute: 16 min rounds to 20', calcCharge(16, pm), { minutes: 20, chargePaise: 10000, slots: 0 });
eq('per-minute: 61 min rounds to 65', calcCharge(61, pm), { minutes: 65, chargePaise: 32500, slots: 0 });

// ── FIXED_SLOT ─────────────────────────────────────────────
const fs = { ...DEFAULT_PRICING, mode: 'FIXED_SLOT' as const, slotMinutes: 60, slotPricePaise: 30000 };
eq('fixed-slot: 10 min = 1 slot', calcCharge(10, fs), { minutes: 60, chargePaise: 30000, slots: 1 });
eq('fixed-slot: 60 min = 1 slot', calcCharge(60, fs), { minutes: 60, chargePaise: 30000, slots: 1 });
eq('fixed-slot: 61 min = 2 slots', calcCharge(61, fs), { minutes: 120, chargePaise: 60000, slots: 2 });
eq('fixed-slot: 130 min = 3 slots', calcCharge(130, fs), { minutes: 180, chargePaise: 90000, slots: 3 });

// ── balance capping (never negative) ───────────────────────
eq('cap: charge above balance is capped', capCharge(60000, 14500), 14500);
eq('cap: charge below balance unchanged', capCharge(7500, 14500), 7500);
eq('cap: zero balance -> zero charge', capCharge(7500, 0), 0);

// ── derived rate ───────────────────────────────────────────
eq('derived per-minute (PER_MINUTE)', perMinuteRate(pm), 500);
eq('derived per-minute (FIXED_SLOT)', perMinuteRate(fs), 500);

// ── money formatting ───────────────────────────────────────
eq('formatPaise Indian grouping', formatPaise(12345678), '₹1,23,457');
eq('formatPaise zero', formatPaise(0), '₹0');
eq('rupeesToPaise rounding', rupeesToPaise(99.999), 10000);
eq('paiseToRupees', paiseToRupees(123456), 1234.56);

console.log(failed === 0 ? 'ALL TESTS PASSED' : `${failed} TEST(S) FAILED`);
if (failed > 0) throw new Error(`${failed} pricing test(s) failed`);
