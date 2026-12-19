const IST = 'Asia/Kolkata';

export function fmtTime(ts: string | Date | null | undefined): string {
  if (!ts) return '—';
  const d = typeof ts === 'string' ? new Date(ts) : ts;
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: IST });
}

export function fmtDate(ts: string | Date | null | undefined): string {
  if (!ts) return '—';
  const d = typeof ts === 'string' ? new Date(ts) : ts;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: IST });
}

export function fmtDateTime(ts: string | Date | null | undefined): string {
  if (!ts) return '—';
  return `${fmtDate(ts)}, ${fmtTime(ts)}`;
}

/** "2h 15m" style duration from minutes. */
export function fmtDurationMin(mins: number): string {
  const m = Math.max(0, Math.round(mins));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r}m`;
  return `${h}h ${r}m`;
}

export function fmtClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Elapsed billable ms for an active session (server start time, minus paused). */
export function elapsedMs(
  startedAt: string,
  totalPausedMs: number,
  pausedAt: string | null,
): number {
  const start = new Date(startedAt).getTime();
  const now = pausedAt ? new Date(pausedAt).getTime() : Date.now();
  return Math.max(0, now - start - totalPausedMs);
}

export function isToday(ts: string | Date): boolean {
  const d = typeof ts === 'string' ? new Date(ts) : ts;
  const now = new Date();
  return (
    d.toLocaleDateString('en-IN', { timeZone: IST }) === now.toLocaleDateString('en-IN', { timeZone: IST })
  );
}

export function startOfTodayIST(): Date {
  const now = new Date();
  const parts = now.toLocaleString('en-IN', { timeZone: IST, hour12: false }).split(/[/: ]/);
  // Simpler: construct from date components.
  const dateStr = now.toLocaleDateString('en-CA', { timeZone: IST }); // YYYY-MM-DD
  return new Date(`${dateStr}T00:00:00+05:30`);
}

export function hourOfDayIST(ts: string | Date): number {
  const d = typeof ts === 'string' ? new Date(ts) : ts;
  return parseInt(d.toLocaleString('en-IN', { hour: '2-digit', hour12: false, timeZone: IST }), 10);
}

export function daysSince(ts: string | Date | null): number | null {
  if (!ts) return null;
  const d = typeof ts === 'string' ? new Date(ts) : ts;
  return Math.floor((Date.now() - d.getTime()) / 86400000);
}
