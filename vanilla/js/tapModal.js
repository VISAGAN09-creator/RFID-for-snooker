import { apiGet, DEMO_STATE } from './data.js';
import { icon } from './icons.js';
import { escapeHtml, formatMoney, playSound, showToast } from './utils.js';

export function dispatchRfidTap(rawUid) {
  const uid = String(rawUid || '').trim().toUpperCase();
  if (!uid) return;

  const badge = document.getElementById('topbar-rfid-status');
  if (badge) {
    badge.innerHTML = `${icon('rfid', 14)} <span>Last tap: ${escapeHtml(uid)}</span>`;
  }

  const event = new CustomEvent('snooker:rfid-tap', {
    cancelable: true,
    detail: { uid },
  });
  const handledByPage = !window.dispatchEvent(event);
  if (!handledByPage) {
    void showTapOverlay(uid);
  }
}

export async function showTapOverlay(rawUid) {
  const uid = String(rawUid || '').trim().toUpperCase();
  const root = document.getElementById('tap-overlay-root');
  if (!root || !uid) return;

  if (!DEMO_STATE.cards.length) {
    try {
      await Promise.all([
        apiGet('cards.php'),
        apiGet('customers.php'),
        apiGet('admin.php?type=settings'),
      ]);
    } catch {
      // Fall through with available state
    }
  }

  const card = DEMO_STATE.cards.find((c) => c.uid.toUpperCase() === uid);
  const customer = DEMO_STATE.customers.find((c) => c.card_uid && c.card_uid.toUpperCase() === uid);
  const isBlocked = card && card.status !== 'active';
  const isUnknown = !card;

  const settings = DEMO_STATE.settings || {};
  const rate = Number(settings.per_minute_rate ?? 4);
  const alertMins = Number(settings.low_balance_alert_minutes ?? 15);
  const minBalance = Math.max(100, Math.round(rate * alertMins));
  const balance = customer ? Number(customer.balance) : Number(card?.balance ?? 0);
  const isLowBalance = Boolean(card && !isBlocked && balance < minBalance);

  playSound(isBlocked || isUnknown || isLowBalance ? 'error' : 'success');
  if (isLowBalance && card) {
    showToast(`Low balance for ${card.customer} (${formatMoney(balance)}). Recommended minimum: ${formatMoney(minBalance)}.`, true);
  }

  const badgeClass = isUnknown || isBlocked || isLowBalance ? 'badge-bad' : 'badge-ok';
  const statusLabel = isUnknown
    ? 'Unknown card'
    : isBlocked
      ? `Card ${card.status}`
      : isLowBalance
        ? 'Low balance'
        : 'Card verified';

  root.innerHTML = `
    <div class="tap-overlay" id="tap-overlay-backdrop">
      <div class="tap-card ${isUnknown || isBlocked || isLowBalance ? 'tap-card--error' : ''}" role="dialog" aria-modal="true" aria-labelledby="tap-title">
        <div class="badge ${badgeClass}" style="margin-bottom:var(--space-sm);">
          ${icon(isUnknown || isBlocked || isLowBalance ? 'alert' : 'rfid', 14)}
          <span>${escapeHtml(statusLabel)}</span>
        </div>
        <h2 id="tap-title" style="font-size:var(--text-xl);margin-bottom:var(--space-2xs);">${escapeHtml(card ? card.customer : 'Unregistered Card')}</h2>
        <div class="mono" style="font-size:var(--text-sm);color:var(--color-muted);margin-bottom:var(--space-md);">${escapeHtml(uid)}</div>
        ${card && !isBlocked ? `
          <div class="panel-recessed" style="margin-bottom:var(--space-md);">
            <div class="readout-label">Available wallet balance</div>
            <div class="mono" style="font-size:var(--text-2xl);font-weight:600;color:${isLowBalance ? 'var(--color-bad)' : 'var(--color-ink)'};">${formatMoney(balance)}</div>
          </div>
        ` : ''}
        ${isLowBalance ? `<p style="font-size:var(--text-sm);color:var(--color-bad);margin-bottom:var(--space-md);">Balance below ${formatMoney(minBalance)}. Insufficient balance to start a session.</p>` : ''}
        ${isUnknown ? `<p style="font-size:var(--text-sm);color:var(--color-muted);margin-bottom:var(--space-md);">This UID is not assigned to any member yet.</p>` : ''}
        <div style="display:flex;gap:var(--space-xs);justify-content:center;flex-wrap:wrap;">
          ${card && !isBlocked ? `
            <a href="#/counter?uid=${encodeURIComponent(uid)}" class="btn btn-primary btn-sm" id="tap-go-counter">Open in Counter</a>
          ` : isUnknown ? `
            <a href="#/counter?uid=${encodeURIComponent(uid)}" class="btn btn-primary btn-sm" id="tap-go-counter">Register Card</a>
          ` : ''}
          <button type="button" class="btn btn-sm" id="close-tap-overlay">Dismiss</button>
        </div>
      </div>
    </div>
  `;

  const close = () => { root.innerHTML = ''; };
  const autoTimer = setTimeout(close, 5000);
  const cleanupClose = () => {
    clearTimeout(autoTimer);
    close();
  };

  root.querySelector('#close-tap-overlay').addEventListener('click', cleanupClose);
  root.querySelector('#tap-go-counter')?.addEventListener('click', cleanupClose);
  root.querySelector('#tap-overlay-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'tap-overlay-backdrop') cleanupClose();
  });
}

export async function openSimulateTapModal() {
  const root = document.getElementById('modal-root');
  if (!root) return;

  if (!DEMO_STATE.cards.length) {
    try {
      await Promise.all([apiGet('cards.php'), apiGet('customers.php')]);
    } catch {
      // ignore if offline
    }
  }

  let query = '';
  const draw = () => {
    const filtered = DEMO_STATE.cards
      .filter((c) =>
        (c.customer || '').toLowerCase().includes(query.toLowerCase()) ||
        (c.uid || '').toLowerCase().includes(query.toLowerCase())
      )
      .slice(0, 8);

    root.innerHTML = `
      <div class="modal-backdrop" id="sim-tap-backdrop">
        <div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="sim-tap-title">
          <div class="modal-header">
            <div>
              <h3 id="sim-tap-title">Simulate RFID Card Tap</h3>
              <p style="font-size:var(--text-xs);color:var(--color-muted);margin-top:var(--space-3xs);">Triggers the exact same reader pipeline as physical USB scans (Shortcut: F9)</p>
            </div>
            <button type="button" class="btn btn-sm" id="sim-tap-close" aria-label="Close dialog">${icon('close', 14)}</button>
          </div>
          <div class="field">
            <label for="sim-tap-search">Search registered cards (${DEMO_STATE.cards.length} total)</label>
            <input id="sim-tap-search" class="input" placeholder="Search member name or RFID UID" value="${escapeHtml(query)}" />
          </div>
          <div class="field">
            <div style="display:flex;flex-direction:column;gap:var(--space-xs);max-height:240px;overflow-y:auto;">
              ${filtered.map((c) => {
                const cust = DEMO_STATE.customers.find((m) => m.card_uid && m.card_uid.toUpperCase() === c.uid.toUpperCase());
                const bal = cust ? cust.balance : c.balance;
                return `
                  <button type="button" class="btn" style="justify-content:space-between;" data-sim-uid="${escapeHtml(c.uid)}">
                    <span><strong>${escapeHtml(c.customer)}</strong> <span class="mono" style="color:var(--color-muted);">(${escapeHtml(c.uid)})</span></span>
                    <span class="badge ${c.status !== 'active' ? 'badge-bad' : 'badge-ok'}">${c.status !== 'active' ? escapeHtml(c.status) : formatMoney(bal)}</span>
                  </button>
                `;
              }).join('')}
              <button type="button" class="btn" style="justify-content:space-between;" data-sim-uid="RFID-UNKNOWN">
                <span><strong>Unregistered Card</strong> <span class="mono" style="color:var(--color-muted);">(RFID-UNKNOWN)</span></span>
                <span class="badge badge-bad">Test unknown</span>
              </button>
            </div>
          </div>
          <div class="field" style="margin-top:var(--space-md);margin-bottom:0;">
            <label for="manual-uid-input">Or enter custom card UID</label>
            <div style="display:flex;gap:var(--space-xs);">
              <input id="manual-uid-input" class="input mono" placeholder="RFID-1001" />
              <button type="button" id="manual-uid-go" class="btn btn-primary">Tap Card</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const close = () => { root.innerHTML = ''; };
    root.querySelector('#sim-tap-close').addEventListener('click', close);
    root.querySelector('#sim-tap-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'sim-tap-backdrop') close();
    });

    const searchEl = root.querySelector('#sim-tap-search');
    searchEl.addEventListener('input', (e) => {
      query = e.target.value;
      draw();
      const el = root.querySelector('#sim-tap-search');
      if (el) {
        el.focus();
        el.setSelectionRange(query.length, query.length);
      }
    });

    root.querySelectorAll('[data-sim-uid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = btn.dataset.simUid;
        close();
        dispatchRfidTap(uid);
      });
    });

    const triggerManual = () => {
      const uid = root.querySelector('#manual-uid-input').value.trim().toUpperCase();
      if (!uid) return;
      close();
      dispatchRfidTap(uid);
    };

    root.querySelector('#manual-uid-go').addEventListener('click', triggerManual);
    root.querySelector('#manual-uid-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        triggerManual();
      }
    });
  };

  draw();
}
