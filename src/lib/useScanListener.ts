import { useEffect, useRef } from 'react';

/**
 * Global keyboard-wedge RFID listener.
 *
 * USB readers act like keyboards: they type the UID extremely fast (1-15 ms between
 * keystrokes) and finish with Enter. Human typing is slower (50 ms+ between keys), so we
 * collect bursts with inter-key gaps under 50 ms, require Enter to terminate, and require
 * a minimum length. Works on any screen because it attaches to window.
 */
export interface ScanHandler {
  (uid: string): void;
}

const MAX_GAP_MS = 50;
const DEDUP_MS = 2000;
const MIN_LEN = 4;

export function useScanListener(onScan: ScanHandler): void {
  const cbRef = useRef(onScan);
  cbRef.current = onScan;

  useEffect(() => {
    let buf = '';
    let last = 0;
    let lastUid = '';
    let lastAt = 0;

    const reset = () => { buf = ''; };

    const onKey = (e: KeyboardEvent) => {
      const now = performance.now();

      if (e.key === 'Enter') {
        const candidate = buf;
        reset();
        if (candidate.length < MIN_LEN) return;
        if (now - last > MAX_GAP_MS * 12) return; // buffer went stale
        // normalize: trim, uppercase, strip common prefix/suffix noise
        const uid = candidate.trim().toUpperCase();
        if (!uid) return;
        if (uid === lastUid && now - lastAt < DEDUP_MS) return;
        lastUid = uid;
        lastAt = now;
        cbRef.current(uid);
        return;
      }

      const gap = now - last;
      last = now;

      if (e.key.length === 1) {
        if (gap > MAX_GAP_MS && buf.length > 0) {
          // slow human typing — discard and start over
          reset();
        }
        if (gap > MAX_GAP_MS) {
          buf = e.key;
        } else {
          buf += e.key;
        }
        if (buf.length > 64) reset();
      } else if (e.key === 'Backspace' || e.key === 'Escape') {
        reset();
      }
    };

    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
}
