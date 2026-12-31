import { apiGet, apiPost, DEMO_STATE } from '../data.js';
import { icon } from '../icons.js';
import { escapeHtml, formatDateTime, formatDuration, formatMoney, playSound, showToast } from '../utils.js';

let liveTimerInterval = null;
const alertedSlots = new Set();

function snookerTableSvg(status) {
  const isPlaying = status === 'playing' || status === 'winner_stays';
  const cloth = status === 'reserved'
    ? 'var(--color-felt-reserved)'
    : isPlaying
      ? 'var(--color-felt-live)'
      : 'var(--color-felt)';

  return `
    <svg class="table-diagram" viewBox="0 0 240 120" aria-hidden="true">
      <rect x="2" y="2" width="236" height="116" rx="10" fill="var(--color-felt-wood)" stroke="var(--color-felt-wood-edge)" stroke-width="2"/>
      <rect x="14" y="14" width="212" height="92" rx="5" fill="${cloth}"/>
      <line x1="62" y1="14" x2="62" y2="106" stroke="rgba(255,255,255,0.28)" stroke-width="1"/>
      <path d="M 62 42 A 18 18 0 0 0 62 78" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1"/>
      <circle cx="14" cy="14" r="5" fill="var(--color-felt-pocket)"/>
      <circle cx="120" cy="13" r="5" fill="var(--color-felt-pocket)"/>
      <circle cx="226" cy="14" r="5" fill="var(--color-felt-pocket)"/>
      <circle cx="14" cy="106" r="5" fill="var(--color-felt-pocket)"/>
      <circle cx="120" cy="107" r="5" fill="var(--color-felt-pocket)"/>
      <circle cx="226" cy="106" r="5" fill="var(--color-felt-pocket)"/>
      ${isPlaying ? `
        <circle cx="62" cy="42" r="3.5" fill="#eab308"/>
        <circle cx="62" cy="78" r="3.5" fill="#22c55e"/>
        <circle cx="120" cy="60" r="3.5" fill="#3b82f6"/>
        <circle cx="162" cy="60" r="3.5" fill="#ec4899"/>
        <circle cx="204" cy="60" r="3.5" fill="#18181b"/>
        <circle cx="174" cy="54" r="3.5" fill="#ef4444"/>
        <circle cx="180" cy="60" r="3.5" fill="#ef4444"/>
        <circle cx="174" cy="66" r="3.5" fill="#ef4444"/>
        <circle cx="186" cy="51" r="3.5" fill="#ef4444"/>
        <circle cx="186" cy="69" r="3.5" fill="#ef4444"/>
        <circle cx="48" cy="60" r="3.8" fill="#f8fafc"/>
      ` : ''}
    </svg>
  `;
}

function getAsiaTime() {
  return new Date().toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }) + ' IST';
}

function updateLiveTimers(tables, settings) {
  const clockEl = document.getElementById('asia-clock');
  if (clockEl) clockEl.textContent = getAsiaTime();

  tables.forEach((t) => {
    if (!t.started_at || (t.status !== 'playing' && t.status !== 'winner_stays')) return;
    const timeBase = t.session_status === 'paused' ? t.session_paused_at : (t.session_started_at || t.started_at);
    const elapsedSec = Math.max(0, Math.floor((Date.now() - new Date(timeBase).getTime()) / 1000));
    const timerEl = document.querySelector(`[data-timer-id="${t.id}"]`);
    const billEl = document.querySelector(`[data-bill-id="${t.id}"]`);
    const slotEl = document.querySelector(`[data-slot-id="${t.id}"]`);

    if (timerEl) timerEl.textContent = formatDuration(elapsedSec);
    if (billEl) {
      const runningBill = t.game_type === 'winner_stays'
        ? (Number(t.streak) || 1) * (Number(t.frame_rate) || 60)
        : t.slot_minutes > 0
          ? Math.round((t.slot_minutes / Math.max(1, Number(settings.slot_minutes)) * Number(settings.slot_price)))
          : Math.round((elapsedSec / 60) * (Number(t.rate_per_min) || 5));
      billEl.textContent = formatMoney(runningBill);
    }

    if (t.slot_minutes && slotEl) {
      const remainingSec = Math.max(0, t.slot_minutes * 60 - elapsedSec);
      slotEl.textContent = `Left: ${formatDuration(remainingSec)}`;
      if (remainingSec > 0 && remainingSec <= 300) {
        slotEl.className = 'badge badge-warn';
        if (!alertedSlots.has(t.id)) {
          alertedSlots.add(t.id);
          playSound('error');
          showToast(`${t.name}: 5 minutes remaining in slot.`, true);
        }
      }
    }
  });
}

function openStartTableModal(table, slotMinutes, onStarted) {
  const root = document.getElementById('modal-root');
  if (!root) return;

  let uidValue = '';
  let tapListener = null;

  const cleanup = () => {
    if (tapListener) {
      window.removeEventListener('snooker:rfid-tap', tapListener);
      tapListener = null;
    }
    root.innerHTML = '';
  };

  const draw = () => {
    const uidUpper = uidValue.trim().toUpperCase();
    const card = uidUpper ? DEMO_STATE.cards.find((c) => c.uid.toUpperCase() === uidUpper) : null;
    const cust = uidUpper ? DEMO_STATE.customers.find((c) => c.card_uid && c.card_uid.toUpperCase() === uidUpper) : null;
    const isBlocked = card && card.status !== 'active';

    root.innerHTML = `
      <div class="modal-backdrop" id="lf-start-backdrop">
        <div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="lf-start-title">
          <div class="modal-header">
            <div>
              <h3 id="lf-start-title">Start Session on ${escapeHtml(table.name)}</h3>
              <p style="font-size:var(--text-xs);color:var(--color-muted);margin-top:var(--space-3xs);">
                ${escapeHtml(table.type)} · ${slotMinutes > 0 ? `${slotMinutes}m Prepaid Slot` : `Open (${formatMoney(table.rate_per_min)}/min)`}
              </p>
            </div>
            <button type="button" class="btn btn-sm" id="lf-start-close" aria-label="Close">${icon('close', 14)}</button>
          </div>

          <div class="rfid-zone ${card && !isBlocked && cust ? 'rfid-zone--verified' : isBlocked || (uidUpper && !card) ? 'rfid-zone--error' : 'rfid-zone--listening'}" style="margin-bottom:var(--space-md);">
            <div class="rfid-zone-head">
              <div class="rfid-status-row">
                <div class="rfid-icon-box">${icon('rfid', 18)}</div>
                <div>
                  <strong>${cust && !isBlocked ? escapeHtml(cust.name) : 'Tap player RFID card'}</strong>
                  <div style="font-size:var(--text-xs);color:var(--color-muted);">Scan on USB reader or enter UID below</div>
                </div>
              </div>
              ${cust && !isBlocked ? `<span class="mono" style="font-weight:600;">${formatMoney(cust.balance)}</span>` : ''}
            </div>
            <div class="field" style="margin-bottom:0;">
              <label for="lf-start-uid">Player RFID Card UID</label>
              <input id="lf-start-uid" class="input mono" placeholder="e.g. RFID-1001" value="${escapeHtml(uidValue)}" autocomplete="off" />
            </div>
          </div>

          ${uidUpper && (!card || !cust) ? `
            <div class="alert-box alert-box--error" style="margin-bottom:var(--space-md);" role="alert">
              ${icon('alert', 16)}
              <span>Card ${escapeHtml(uidUpper)} is unknown or not linked to a customer.</span>
            </div>
          ` : isBlocked ? `
            <div class="alert-box alert-box--error" style="margin-bottom:var(--space-md);" role="alert">
              ${icon('alert', 16)}
              <span>Card ${escapeHtml(uidUpper)} is ${escapeHtml(card.status)}.</span>
            </div>
          ` : ''}

          <div class="field">
            <label>Or pick active card for quick test</label>
            <div style="display:flex;gap:var(--space-xs);flex-wrap:wrap;">
              ${DEMO_STATE.cards.filter((c) => c.status === 'active').slice(0, 5).map((c) => `
                <button type="button" class="btn btn-sm lf-quick-uid" data-uid="${escapeHtml(c.uid)}">${escapeHtml(c.customer)} (${escapeHtml(c.uid)})</button>
              `).join('')}
            </div>
          </div>

          <div style="display:flex;justify-content:flex-end;gap:var(--space-xs);margin-top:var(--space-md);">
            <button type="button" class="btn" id="lf-start-cancel">Cancel</button>
            <button type="button" class="btn btn-primary" id="lf-start-confirm" ${!card || isBlocked || !cust ? 'disabled' : ''}>
              ${icon('play', 14)} Start Session
            </button>
          </div>
        </div>
      </div>
    `;

    root.querySelector('#lf-start-close').addEventListener('click', cleanup);
    root.querySelector('#lf-start-cancel').addEventListener('click', cleanup);
    root.querySelector('#lf-start-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'lf-start-backdrop') cleanup();
    });

    const inputEl = root.querySelector('#lf-start-uid');
    inputEl.addEventListener('input', (e) => {
      uidValue = e.target.value;
      draw();
      const next = root.querySelector('#lf-start-uid');
      if (next) {
        next.focus();
        next.setSelectionRange(uidValue.length, uidValue.length);
      }
    });

    root.querySelectorAll('.lf-quick-uid').forEach((b) => {
      b.addEventListener('click', () => {
        uidValue = b.dataset.uid;
        draw();
      });
    });

    root.querySelector('#lf-start-confirm').addEventListener('click', async (event) => {
      if (!card || isBlocked || !cust) return;
      const btn = event.currentTarget;
      btn.disabled = true;
      btn.setAttribute('aria-busy', 'true');
      try {
        const result = await apiPost('tables.php', {
          action: 'start',
          id: table.id,
          player: cust.name,
          card_uid: card.uid,
          slot_minutes: slotMinutes,
        });
        playSound('success');
        cleanup();
        showToast(result.charge
          ? `Charged ${formatMoney(result.charge)} & started ${result.slot_minutes}m slot`
          : `Started session for ${cust.name}`);
        onStarted();
      } catch (err) {
        playSound('error');
        btn.disabled = false;
        btn.removeAttribute('aria-busy');
        showToast(err instanceof Error ? err.message : 'Could not start session', true);
      }
    });
  };

  tapListener = (event) => {
    if (!root.querySelector('#lf-start-backdrop')) return;
    event.preventDefault();
    uidValue = event.detail?.uid || '';
    draw();
  };
  window.addEventListener('snooker:rfid-tap', tapListener);
  draw();
}

export async function renderLiveFloor(container) {
  if (liveTimerInterval) {
    clearInterval(liveTimerInterval);
    liveTimerInterval = null;
  }

  const [tables, ledger, customers, cards, settings, analytics] = await Promise.all([
    apiGet('tables.php'),
    apiGet('ledger.php'),
    apiGet('customers.php'),
    apiGet('cards.php'),
    apiGet('admin.php?type=settings'),
    apiGet('admin.php?type=analytics&days=7'),
  ]);
  DEMO_STATE.customers = customers;
  DEMO_STATE.cards = cards;
  DEMO_STATE.settings = settings;

  const activeCount = tables.filter((t) => t.status === 'playing' || t.status === 'winner_stays').length;
  const lowBalanceThreshold = Number(settings.per_minute_rate) * Number(settings.low_balance_alert_minutes);
  const lowBalCount = tables.filter((table) => {
    if (table.status !== 'playing') return false;
    const customer = customers.find((item) => item.card_uid === table.card_uid);
    return customer && Number(customer.balance) < lowBalanceThreshold;
  }).length;
  const todayRevenue = Number(analytics.payments?.upi || 0) + Number(analytics.payments?.cash || 0);

  container.innerHTML = `
    <div class="page-head">
      <div>
        <h2>Live Floor</h2>
        <p class="page-sub">Real-time table status, elapsed timers and 5-minute slot alerts.</p>
      </div>
      <div class="page-actions">
        <span id="asia-clock" class="badge mono">${getAsiaTime()}</span>
        <span class="badge ${activeCount > 0 ? 'badge-ok' : ''}">${activeCount} of ${tables.length} tables live</span>
        <a href="#/counter" class="btn btn-sm">${icon('counter', 14)} Open Counter</a>
      </div>
    </div>

    <div class="kpi-strip">
      <div class="kpi-cell">
        <span class="kpi-label">Today's Top-up Revenue</span>
        <span class="kpi-value mono">${formatMoney(todayRevenue)}</span>
        <span class="kpi-meta">Cash and UPI collections</span>
      </div>
      <div class="kpi-cell">
        <span class="kpi-label">Active Tables</span>
        <span class="kpi-value mono">${activeCount} / ${tables.length}</span>
        <span class="kpi-meta">${tables.length - activeCount} available or reserved</span>
      </div>
      <div class="kpi-cell">
        <span class="kpi-label">Players on Floor</span>
        <span class="kpi-value mono">${activeCount}</span>
        <span class="kpi-meta">Tracked by RFID card</span>
      </div>
      <div class="kpi-cell">
        <span class="kpi-label">Low Balance Alerts</span>
        <span class="kpi-value mono" style="color:${lowBalCount > 0 ? 'var(--color-bad)' : 'var(--color-ok)'};">${lowBalCount}</span>
        <span class="kpi-meta">${lowBalCount > 0 ? 'Recharge recommended' : 'All active wallets healthy'}</span>
      </div>
    </div>

    <div class="split-floor">
      <div class="grid-2">
        ${tables.map((t) => {
          const timeBase = t.session_status === 'paused' ? t.session_paused_at : (t.session_started_at || t.started_at);
          const elapsedSec = timeBase ? Math.floor((Date.now() - new Date(timeBase).getTime()) / 1000) : 0;
          const currentCustomer = customers.find((customer) => customer.card_uid === t.card_uid);
          const walletBalance = currentCustomer ? currentCustomer.balance : t.balance;
          const runningBill = t.game_type === 'winner_stays'
            ? (Number(t.streak) || 1) * (Number(t.frame_rate) || 60)
            : t.slot_minutes > 0
              ? Math.round((t.slot_minutes / Math.max(1, Number(settings.slot_minutes)) * Number(settings.slot_price)))
              : Math.round((elapsedSec / 60) * (Number(t.rate_per_min) || 5));
          const badgeClass = t.status === 'playing' ? 'badge-ok'
            : t.status === 'winner_stays' ? 'badge-cool'
            : t.status === 'reserved' ? 'badge-warn' : '';

          return `
            <div class="panel-tight" data-table-id="${escapeHtml(t.id)}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:var(--space-xs);">
                <div>
                  <h3>${escapeHtml(t.name)}</h3>
                  <div style="font-size:var(--text-xs);color:var(--color-muted);">${escapeHtml(t.type)}</div>
                </div>
                <span class="badge ${badgeClass}">${escapeHtml(t.status.replace('_', ' '))}</span>
              </div>
              ${snookerTableSvg(t.status)}
              <div style="display:flex;justify-content:space-between;font-size:var(--text-sm);margin:var(--space-xs) 0;">
                <span>Player: <strong>${escapeHtml(t.player || '—')}</strong></span>
                <span class="mono" data-timer-id="${escapeHtml(t.id)}">${timeBase ? formatDuration(elapsedSec) : '00:00'}</span>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:var(--text-sm);margin-bottom:var(--space-sm);">
                <span>Bill: <strong class="mono" data-bill-id="${escapeHtml(t.id)}">${formatMoney(runningBill)}</strong></span>
                <span>Wallet: <strong class="mono">${t.player ? formatMoney(walletBalance) : '—'}</strong></span>
              </div>
              ${t.slot_minutes && timeBase ? `<div style="margin-bottom:var(--space-xs);"><span class="badge badge-cool" data-slot-id="${escapeHtml(t.id)}">Left: ${formatDuration(Math.max(0, t.slot_minutes * 60 - elapsedSec))}</span></div>` : ''}
              <div style="display:flex;gap:var(--space-xs);align-items:center;flex-wrap:wrap;">
                ${t.status === 'free'
                  ? `<select class="select" data-slot-select="${escapeHtml(t.id)}" style="width:auto;min-width:110px;">
                       <option value="0">Open</option>
                       <option value="30">30m Slot</option>
                       <option value="60">60m Slot</option>
                       <option value="90">90m Slot</option>
                     </select>
                     <button type="button" class="btn btn-primary btn-sm" data-action="start" data-id="${escapeHtml(t.id)}">${icon('play', 13)} Start Session</button>`
                  : t.status === 'playing'
                    ? `${t.session_status === 'paused'
                      ? `<button type="button" class="btn btn-sm" data-action="resume" data-session-id="${escapeHtml(t.session_id)}">${icon('play', 13)} Resume</button>`
                      : `<button type="button" class="btn btn-sm" data-action="pause" data-session-id="${escapeHtml(t.session_id)}">${icon('pause', 13)} Pause</button>
                         ${Number(t.slot_minutes) > 0 ? `<button type="button" class="btn btn-sm" data-action="extend" data-session-id="${escapeHtml(t.session_id)}">Extend slot</button>` : ''}`}
                       <button type="button" class="btn btn-danger btn-sm" data-action="stop" data-id="${escapeHtml(t.id)}">${icon('stop', 13)} Stop & Bill</button>`
                    : `<span class="badge">${t.status === 'reserved' ? 'Reserved' : t.status === 'maintenance' ? 'Unavailable' : 'Winner Stays board'}</span>`}
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <aside class="panel-tight">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:var(--space-sm);">
          <h3>Recent Wallet Activity</h3>
          <a href="#/ledger" class="btn btn-quiet btn-sm">Ledger</a>
        </div>
        <div style="display:flex;flex-direction:column;">
          ${ledger.slice(0, 6).map((l) => `
            <div class="receipt-row">
              <div style="min-width:0;">
                <div style="font-size:var(--text-sm);font-weight:600;">${escapeHtml(l.customer)}</div>
                <div style="font-size:var(--text-xs);color:var(--color-muted);">${escapeHtml(l.note)} · ${escapeHtml(formatDateTime(l.time))}</div>
              </div>
              <span class="mono" style="font-size:var(--text-xs);font-weight:600;color:${Number(l.amount) >= 0 ? 'var(--color-ok)' : 'var(--color-bad)'};">
                ${Number(l.amount) >= 0 ? '+' : ''}${formatMoney(l.amount)}
              </span>
            </div>
          `).join('') || `<p style="font-size:var(--text-sm);color:var(--color-muted);">No wallet entries yet.</p>`}
        </div>
      </aside>
    </div>
  `;

  liveTimerInterval = setInterval(() => updateLiveTimers(tables, settings), 1000);

  container.querySelectorAll('[data-action="start"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      const table = tables.find((t) => t.id === id);
      if (!table) return;
      const slotSelect = container.querySelector(`[data-slot-select="${id}"]`);
      const slotMinutes = slotSelect ? Number(slotSelect.value) : 0;
      alertedSlots.delete(id);
      openStartTableModal(table, slotMinutes, () => {
        void renderLiveFloor(container);
      });
    });
  });

  const openExtendConfirmModal = (table, sessionId) => {
    const root = document.getElementById('modal-root');
    if (!root) return;

    const addMinutes = Number(settings.slot_minutes || 60);
    const slotPrice = Number(settings.slot_price || 300);
    const currentCustomer = customers.find((c) => c.card_uid === table.card_uid);
    const currentBalance = Number(currentCustomer ? currentCustomer.balance : table.balance || 0);
    const balanceAfter = currentBalance - slotPrice;
    const insufficient = currentBalance < slotPrice;

    const close = () => { root.innerHTML = ''; };

    root.innerHTML = `
      <div class="modal-backdrop" id="lf-extend-backdrop">
        <div class="modal-box" style="max-width:440px;" role="dialog" aria-modal="true" aria-labelledby="lf-extend-title">
          <div class="modal-header">
            <h3 id="lf-extend-title">Confirm Extend Slot</h3>
            <button type="button" class="btn btn-sm" id="lf-extend-close" aria-label="Close">${icon('close', 14)}</button>
          </div>
          <p style="font-size:var(--text-sm);color:var(--color-muted);margin-bottom:var(--space-sm);">
            Extend the prepaid slot on <strong>${escapeHtml(table.name)}</strong> for <strong>${escapeHtml(table.player || 'Player')}</strong>?
          </p>
          ${insufficient ? `
            <div class="alert-box alert-box--error" style="margin-bottom:var(--space-sm);" role="alert">
              ${icon('alert', 16)}
              <span>Insufficient balance (${formatMoney(currentBalance)}). Need ${formatMoney(slotPrice)} to extend.</span>
            </div>
          ` : ''}
          <div class="receipt-box" style="margin-bottom:var(--space-md);">
            <div class="receipt-row"><span>Table</span><strong>${escapeHtml(table.name)}</strong></div>
            <div class="receipt-row"><span>Player</span><span>${escapeHtml(table.player || '—')}</span></div>
            <div class="receipt-row"><span>Added Time</span><span class="mono">+${addMinutes} minutes</span></div>
            <div class="receipt-row"><span><strong>Slot Charge</strong></span><strong class="mono">${formatMoney(slotPrice)}</strong></div>
            <div class="receipt-row"><span>Current Balance</span><span class="mono">${formatMoney(currentBalance)}</span></div>
            <div class="receipt-row"><span>Balance After Extend</span><strong class="mono">${formatMoney(balanceAfter)}</strong></div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:var(--space-xs);">
            <button type="button" class="btn" id="lf-extend-cancel">Cancel</button>
            <button type="button" class="btn btn-primary" id="lf-extend-confirm" ${insufficient ? 'disabled' : ''}>${icon('check', 15)} Confirm Extend</button>
          </div>
        </div>
      </div>
    `;

    root.querySelector('#lf-extend-close').addEventListener('click', close);
    root.querySelector('#lf-extend-cancel').addEventListener('click', close);
    root.querySelector('#lf-extend-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'lf-extend-backdrop') close();
    });
    root.querySelector('#lf-extend-confirm').addEventListener('click', async (event) => {
      const btn = event.currentTarget;
      btn.disabled = true;
      btn.setAttribute('aria-busy', 'true');
      try {
        const result = await apiPost('sessions.php', {
          action: 'extend',
          session_id: sessionId,
        });
        playSound('success');
        close();
        showToast(`Added ${result.minutes} minutes to the prepaid slot`);
        void renderLiveFloor(container);
      } catch (error) {
        playSound('error');
        btn.disabled = false;
        btn.removeAttribute('aria-busy');
        showToast(error instanceof Error ? error.message : 'Could not extend slot', true);
      }
    });
  };

  container.querySelectorAll('[data-action="pause"], [data-action="resume"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiPost('sessions.php', {
          action: btn.dataset.action,
          session_id: btn.dataset.sessionId,
        });
        showToast(btn.dataset.action === 'pause' ? 'Session paused' : 'Session resumed');
        void renderLiveFloor(container);
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Session update failed', true);
      }
    });
  });

  container.querySelectorAll('[data-action="extend"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sessionId = btn.dataset.sessionId;
      const tableEl = btn.closest('[data-table-id]');
      const tableId = tableEl?.dataset.tableId;
      const table = tables.find((t) => t.id === tableId);
      if (!table) return;
      openExtendConfirmModal(table, sessionId);
    });
  });

  container.querySelectorAll('[data-action="stop"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      alertedSlots.delete(id);
      try {
        const result = await apiPost('tables.php', { action: 'stop', id });
        showToast(`Session complete · charged ${formatMoney(result.charge)}`);
        void renderLiveFloor(container);
      } catch (e) {
        showToast(e instanceof Error ? e.message : 'Could not stop session', true);
      }
    });
  });
}
