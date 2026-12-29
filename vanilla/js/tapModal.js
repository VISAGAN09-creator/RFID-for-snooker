import { DEMO_STATE } from './data.js';
import { escapeHtml, formatMoney, playSound, showToast } from './utils.js';

export function showTapOverlay(uid) {
  const root = document.getElementById('tap-overlay-root');
  if (!root) return;

  const card = DEMO_STATE.cards.find((c) => c.uid.toUpperCase() === uid.toUpperCase());
  const isBlocked = card && card.status === 'blocked';
  const isUnknown = !card;
  const minBalance = Number(DEMO_STATE.settings?.min_balance ?? 100);
  const isLowBalance = Boolean(card && !isBlocked && Number(card.balance) < minBalance);

  playSound(isBlocked || isUnknown || isLowBalance ? 'error' : 'success');
  if (isLowBalance) {
    showToast(`Low balance for ${card.customer} (${formatMoney(card.balance)}). Minimum required: ${formatMoney(minBalance)}.`, true);
  }

  root.innerHTML = `
    <div class="tap-overlay" id="tap-overlay-backdrop">
      <div class="tap-card">
        <div class="badge ${isBlocked || isUnknown || isLowBalance ? 'badge-bad' : 'badge-accent'}" style="margin-bottom:12px;">
          ${isUnknown ? 'UNKNOWN CARD' : isBlocked ? 'CARD BLOCKED' : isLowBalance ? 'LOW BALANCE' : 'RFID CARD TAPPED'}
        </div>
        <h2 style="font-size:22px;margin-bottom:4px;">${escapeHtml(card ? card.customer : uid)}</h2>
        <div class="mono" style="font-size:13px;color:var(--color-muted);margin-bottom:16px;">${escapeHtml(uid)}</div>
        ${card && !isBlocked ? `<div class="mono" style="font-size:28px;font-weight:700;margin-bottom:${isLowBalance ? '8px' : '16px'};${isLowBalance ? 'color:var(--color-bad,#dc2626);' : ''}">${formatMoney(card.balance)}</div>` : ''}
        ${isLowBalance ? `<div style="font-size:13px;color:var(--color-bad,#dc2626);margin-bottom:16px;">Balance below ${formatMoney(minBalance)} — please recharge at Counter.</div>` : ''}
        <button class="btn btn-dark" id="close-tap-overlay">Dismiss</button>
      </div>
    </div>
  `;

  const close = () => { root.innerHTML = ''; };
  document.getElementById('close-tap-overlay').addEventListener('click', close);
  document.getElementById('tap-overlay-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'tap-overlay-backdrop') close();
  });
  setTimeout(close, 3000);
}

export function openSimulateTapModal() {
  const root = document.getElementById('modal-root');
  if (!root) return;

  let query = '';
  const draw = () => {
    const filtered = DEMO_STATE.cards
      .filter((c) =>
        c.customer.toLowerCase().includes(query.toLowerCase()) ||
        c.uid.toLowerCase().includes(query.toLowerCase())
      )
      .slice(0, 8);

    root.innerHTML = `
      <div class="modal-backdrop" id="sim-tap-backdrop">
        <div class="modal-box">
          <div class="modal-header">
            <h3>Simulate RFID Card Tap (F9)</h3>
            <button class="btn btn-sm" id="sim-tap-close">✕</button>
          </div>
          <div class="field">
            <label>Search Card (${DEMO_STATE.cards.length} total · showing top 8)</label>
            <input id="sim-tap-search" class="input" placeholder="Search customer name or RFID UID..." value="${escapeHtml(query)}" />
          </div>
          <div class="field">
            <div style="display:flex;flex-direction:column;gap:8px;max-height:240px;overflow-y:auto;">
              ${filtered.map((c) => `
                <button class="btn" style="justify-content:space-between;" data-sim-uid="${escapeHtml(c.uid)}">
                  <span><strong>${escapeHtml(c.customer)}</strong> <span class="mono">(${escapeHtml(c.uid)})</span></span>
                  <span class="badge ${c.status === 'blocked' ? 'badge-bad' : 'badge-ok'}">${c.status === 'blocked' ? 'BLOCKED' : formatMoney(c.balance)}</span>
                </button>
              `).join('')}
              <button class="btn" style="justify-content:space-between;" data-sim-uid="RFID-UNKNOWN">
                <span><strong>Unknown Card</strong> <span class="mono">(RFID-UNKNOWN)</span></span>
                <span class="badge badge-bad">ERROR TEST</span>
              </button>
            </div>
          </div>
          <div class="field" style="margin-top:14px;">
            <label>Or Paste UID Manually</label>
            <div style="display:flex;gap:8px;">
              <input id="manual-uid-input" class="input mono" placeholder="RFID-1001" />
              <button id="manual-uid-go" class="btn btn-primary">Tap</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const close = () => { root.innerHTML = ''; };
    document.getElementById('sim-tap-close').addEventListener('click', close);
    document.getElementById('sim-tap-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'sim-tap-backdrop') close();
    });

    const searchEl = document.getElementById('sim-tap-search');
    searchEl.addEventListener('input', (e) => {
      query = e.target.value;
      draw();
      const el = document.getElementById('sim-tap-search');
      el.focus();
      el.setSelectionRange(query.length, query.length);
    });

    root.querySelectorAll('[data-sim-uid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = btn.dataset.simUid;
        close();
        showTapOverlay(uid);
      });
    });

    document.getElementById('manual-uid-go').addEventListener('click', () => {
      const uid = document.getElementById('manual-uid-input').value.trim().toUpperCase();
      if (!uid) return;
      close();
      showTapOverlay(uid);
    });
  };

  draw();
}
