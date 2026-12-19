let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** Short success chirp (two rising notes). */
export function playSuccess(): void {
  const ac = getCtx();
  if (!ac) return;
  const t = ac.currentTime;
  [
    { f: 660, dt: 0 },
    { f: 880, dt: 0.09 },
  ].forEach(({ f, dt }) => {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'sine';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t + dt);
    g.gain.exponentialRampToValueAtTime(0.18, t + dt + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.22);
    o.connect(g).connect(ac.destination);
    o.start(t + dt);
    o.stop(t + dt + 0.25);
  });
}

/** Error buzz (low square). */
export function playError(): void {
  const ac = getCtx();
  if (!ac) return;
  const t = ac.currentTime;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = 'square';
  o.frequency.value = 160;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + 0.32);
}

/** Soft tick for taps/confirmations. */
export function playTick(): void {
  const ac = getCtx();
  if (!ac) return;
  const t = ac.currentTime;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = 'sine';
  o.frequency.value = 1320;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.08, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + 0.14);
}

/** Money-up arpeggio for successful top-ups. */
export function playCash(): void {
  const ac = getCtx();
  if (!ac) return;
  const t = ac.currentTime;
  [523, 659, 784, 1046].forEach((f, i) => {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'triangle';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t + i * 0.07);
    g.gain.exponentialRampToValueAtTime(0.14, t + i * 0.07 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.07 + 0.25);
    o.connect(g).connect(ac.destination);
    o.start(t + i * 0.07);
    o.stop(t + i * 0.07 + 0.28);
  });
}
