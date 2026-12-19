const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const inrFine = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Format integer paise as ₹ with Indian grouping (₹1,23,456). */
export function formatPaise(paise: number, opts?: { fine?: boolean }): string {
  const rupees = paise / 100;
  return opts?.fine ? inrFine.format(rupees) : inr.format(rupees);
}

/** Format rupees (already a rupee amount) with Indian grouping. */
export function formatRupees(rupees: number): string {
  return inr.format(rupees);
}

export function paiseToRupees(paise: number): number {
  return Math.round(paise) / 100;
}

export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100);
}
