export function initScanListener(onScan) {
  let buffer = '';
  let lastKeyTime = 0;
  let lastUid = '';
  let lastUidTime = 0;

  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const now = Date.now();
    if (now - lastKeyTime > 50) {
      buffer = '';
    }
    lastKeyTime = now;

    if (e.key === 'Enter') {
      const uid = buffer.trim().toUpperCase();
      buffer = '';
      if (uid.length >= 4) {
        if (uid === lastUid && now - lastUidTime < 2000) return;
        lastUid = uid;
        lastUidTime = now;
        onScan(uid);
      }
      return;
    }

    if (e.key.length === 1) {
      buffer += e.key;
    }
  });
}
