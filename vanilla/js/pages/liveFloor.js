import { apiGet, apiPost, DEMO_STATE } from '../data.js';
import { escapeHtml, formatDateTime, formatDuration, formatMoney, playSound, showToast } from '../utils.js';

let liveTimerInterval = null;
const alertedSlots = new Set();

function snookerTableSvg(status, tableId = 't1') {
  const isPlaying = status === 'playing' || status === 'winner_stays';
  const cloth = status === 'free' ? '#065f46' : status === 'reserved' ? '#334155' : '#047857';
  const variant = (tableId.charCodeAt(tableId.length - 1) % 3) + 1;
  const cueAngle = variant === 1 ? -12 : variant === 2 ? 18 : 4;
  const cueY = variant === 1 ? 64 : variant === 2 ? 48 : 74;
  const cueX = variant === 1 ? 48 : variant === 2 ? 78 : 56;
  return `
    <svg viewBox="0 0 240 128" style="width:100%;height:auto;border-radius:12px;display:block;margin:10px 0;box-shadow:0 8px 20px rgba(0,0,0,0.22);">
      <defs>
        <radialGradient id="feltGlow" cx="50%" cy="50%" r="60%">
          <stop offset="0%" stop-color="${isPlaying ? '#10b981' : cloth}" stop-opacity="0.95"/>
          <stop offset="100%" stop-color="${cloth}"/>
        </radialGradient>
      </defs>
      <!-- Mahogany Wooden Frame -->
      <rect x="2" y="2" width="236" height="124" rx="14" fill="#3b1d0e" stroke="#6b3416" stroke-width="2.5"/>
      <!-- Inner Cushion & Felt -->
      <rect x="14" y="14" width="212" height="100" rx="8" fill="url(#feltGlow)" stroke="#14532d" stroke-width="2"/>
      <!-- Baulk Line & D -->
      <line x1="62" y1="14" x2="62" y2="114" stroke="rgba(255,255,255,0.28)" stroke-width="1"/>
      <path d="M 62 46 A 18 18 0 0 0 62 82" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1"/>
      <!-- 6 Pockets -->
      <circle cx="14" cy="14" r="5.5" fill="#020617" stroke="#ca8a04" stroke-width="1"/>
      <circle cx="120" cy="12" r="5.5" fill="#020617" stroke="#ca8a04" stroke-width="1"/>
      <circle cx="226" cy="14" r="5.5" fill="#020617" stroke="#ca8a04" stroke-width="1"/>
      <circle cx="14" cy="114" r="5.5" fill="#020617" stroke="#ca8a04" stroke-width="1"/>
      <circle cx="120" cy="116" r="5.5" fill="#020617" stroke="#ca8a04" stroke-width="1"/>
      <circle cx="226" cy="114" r="5.5" fill="#020617" stroke="#ca8a04" stroke-width="1"/>
      ${isPlaying ? `
        <!-- Colored Balls -->
        <circle cx="62" cy="46" r="3.5" fill="#eab308"/>
        <circle cx="62" cy="82" r="3.5" fill="#22c55e"/>
        <circle cx="120" cy="64" r="3.5" fill="#3b82f6"/>
        <circle cx="160" cy="64" r="3.5" fill="#ec4899"/>
        <circle cx="204" cy="64" r="3.5" fill="#09090b"/>
        <!-- Scattered Reds -->
        <circle cx="172" cy="58" r="3.5" fill="#ef4444"/>
        <circle cx="178" cy="64" r="3.5" fill="#ef4444"/>
        <circle cx="172" cy="70" r="3.5" fill="#ef4444"/>
        <circle cx="184" cy="54" r="3.5" fill="#ef4444"/>
        <circle cx="184" cy="74" r="3.5" fill="#ef4444"/>
        <!-- Cue Ball + Animated Cue Stick (unique per table) -->
        <g class="ball-roll-${variant}">
          <circle cx="${cueX}" cy="${cueY}" r="3.8" fill="#ffffff"/>
        </g>
        <g transform="translate(${cueX}, ${cueY}) rotate(${cueAngle})">
          <g class="cue-anim">
            <line x1="-42" y1="0" x2="-8" y2="0" stroke="#f59e0b" stroke-width="2.6" stroke-linecap="round"/>
            <line x1="-12" y1="0" x2="-8" y2="0" stroke="#38bdf8" stroke-width="2.6" stroke-linecap="round"/>
          </g>
        </g>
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
          showToast(`⏰ ${t.name}: 5 minutes remaining in slot!`, true);
        }
      }
    }
  });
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
  const activeCount = tables.filter((t) => t.status === 'playing' || t.status === 'winner_stays').length;
  const lowBalanceThreshold = Number(settings.per_minute_rate) * Number(settings.low_balance_alert_minutes);
  const lowBalCount = tables.filter((table) => {
    if (table.status !== 'playing') return false;
    const customer = customers.find((item) => item.card_uid === table.card_uid);
    return customer && Number(customer.balance) < lowBalanceThreshold;
  }).length;
  const todayRevenue = Number(analytics.payments?.upi || 0) + Number(analytics.payments?.cash || 0);

  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:20px;flex-wrap:wrap;gap:12px;">
      <div>
        <h2 style="font-size:24px;font-weight:700;">Live Floor Overview</h2>
        <div style="font-size:13px;color:var(--color-muted);">Real-time table telemetry, active timers & 5-min slot alerts</div>
      </div>
      <div style="display:flex;gap:8px;align-items:center;">
        <span id="asia-clock" class="badge mono" style="font-size:15px;padding:6px 12px;font-weight:700;">${getAsiaTime()}</span>
        <span class="badge badge-ok">● ${activeCount} Tables Live</span>
      </div>
    </div>

    <div class="grid-4" style="margin-bottom:20px;">
      <div class="card kpi-card">
        <span class="kpi-label">Today's Revenue</span>
        <div style="display:flex;align-items:baseline;justify-content:space-between;">
          <span class="kpi-value mono">${formatMoney(todayRevenue)}</span>
          <span class="badge">Cash + UPI top-ups</span>
        </div>
      </div>
      <div class="card kpi-card">
        <span class="kpi-label">Active Tables</span>
        <div style="display:flex;align-items:baseline;justify-content:space-between;">
          <span class="kpi-value mono">${activeCount} / ${tables.length}</span>
          <span class="badge badge-accent">Live</span>
        </div>
      </div>
      <div class="card kpi-card">
        <span class="kpi-label">Active Players</span>
        <div style="display:flex;align-items:baseline;justify-content:space-between;">
          <span class="kpi-value mono">${activeCount}</span>
          <span class="badge">On Floor</span>
        </div>
      </div>
      <div class="card kpi-card">
        <span class="kpi-label">Low Balance Alerts</span>
        <div style="display:flex;align-items:baseline;justify-content:space-between;">
          <span class="kpi-value mono">${lowBalCount}</span>
          <span class="badge ${lowBalCount > 0 ? 'badge-bad' : 'badge-ok'}">${lowBalCount > 0 ? 'Action Needed' : 'All Clear'}</span>
        </div>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:minmax(0,1fr) 310px;gap:20px;align-items:start;">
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
            : t.status === 'winner_stays' ? 'badge-accent'
            : t.status === 'reserved' ? 'badge-warn' : '';
          return `
            <div class="card" data-table-id="${t.id}">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <div>
                  <h3 style="font-size:16px;">${escapeHtml(t.name)}</h3>
                  <div style="font-size:12px;color:var(--color-muted);">${escapeHtml(t.type)}</div>
                </div>
                <span class="badge ${badgeClass}">${escapeHtml(t.status.replace('_', ' ').toUpperCase())}</span>
              </div>
              ${snookerTableSvg(t.status, t.id)}
              <div style="display:flex;justify-content:space-between;font-size:13px;margin:8px 0;">
                <span>Player: <strong>${escapeHtml(t.player || '—')}</strong></span>
                <span class="mono" data-timer-id="${t.id}">${timeBase ? formatDuration(elapsedSec) : '00:00'}</span>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:14px;">
                <span>Bill: <strong class="mono" data-bill-id="${t.id}">${formatMoney(runningBill)}</strong></span>
                <span>Wallet: <strong class="mono">${t.player ? formatMoney(walletBalance) : '—'}</strong></span>
              </div>
              ${t.slot_minutes && timeBase ? `<div style="margin-bottom:10px;"><span class="badge" data-slot-id="${t.id}">Left: ${formatDuration(Math.max(0, t.slot_minutes * 60 - elapsedSec))}</span></div>` : ''}
              <div style="display:flex;gap:8px;align-items:center;">
                ${t.status === 'free'
                  ? `<select class="select" data-slot-select="${t.id}" style="width:auto;padding:4px 8px;font-size:12px;">
                       <option value="0">Open</option>
                       <option value="30">30m Slot</option>
                       <option value="60">60m Slot</option>
                       <option value="90">90m Slot</option>
                     </select>
                     <button class="btn btn-primary btn-sm" data-action="start" data-id="${t.id}">Start Session</button>`
                  : t.status === 'playing'
                    ? `${t.session_status === 'paused'
                      ? `<button class="btn btn-sm" data-action="resume" data-session-id="${escapeHtml(t.session_id)}">Resume</button>`
                      : `<button class="btn btn-sm" data-action="pause" data-session-id="${escapeHtml(t.session_id)}">Pause</button>
                         ${Number(t.slot_minutes) > 0 ? `<button class="btn btn-sm" data-action="extend" data-session-id="${escapeHtml(t.session_id)}">Extend slot</button>` : ''}`}
                       <button class="btn btn-danger btn-sm" data-action="stop" data-id="${t.id}">Stop & Bill</button>`
                    : `<span class="badge">${t.status === 'reserved' ? 'Reservation' : t.status === 'maintenance' ? 'Unavailable' : 'Managed separately'}</span>`}
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <div class="card">
        <h3 style="font-size:15px;margin-bottom:12px;">Live Activity & Alerts</h3>
        <div style="display:flex;flex-direction:column;gap:12px;">
          ${ledger.slice(0, 5).map((l) => `
            <div style="display:flex;justify-content:space-between;align-items:flex-start;padding-bottom:10px;border-bottom:1px solid var(--color-rule);">
              <div>
                <div style="font-size:13px;font-weight:600;">${escapeHtml(l.customer)}</div>
                <div style="font-size:11px;color:var(--color-muted);">${escapeHtml(l.note)} · ${escapeHtml(formatDateTime(l.time))}</div>
              </div>
              <span class="mono" style="font-size:12px;font-weight:700;color:${Number(l.amount) >= 0 ? 'var(--color-ok)' : 'var(--color-bad)'};">
                ${Number(l.amount) >= 0 ? '+' : ''}${formatMoney(l.amount)}
              </span>
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;

  liveTimerInterval = setInterval(() => updateLiveTimers(tables, settings), 1000);

  container.querySelectorAll('[data-action="start"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      const slotSelect = container.querySelector(`[data-slot-select="${id}"]`);
      const slotMinutes = slotSelect ? Number(slotSelect.value) : 0;
      const uid = prompt('Tap or enter Customer RFID Card UID to start (e.g. RFID-1001):', 'RFID-1001');
      if (!uid) return;

      const card = DEMO_STATE.cards.find((c) => c.uid.toUpperCase() === uid.trim().toUpperCase());
      const cust = DEMO_STATE.customers.find((c) => c.card_uid && c.card_uid.toUpperCase() === uid.trim().toUpperCase());
      if (!card || card.status === 'blocked' || !cust) {
        playSound('error');
        return showToast('Card blocked or unknown — cannot start!', true);
      }

      alertedSlots.delete(id);
      try {
        const result = await apiPost('tables.php', {
          action: 'start',
          id,
          player: cust.name,
          card_uid: card.uid,
          slot_minutes: slotMinutes,
        });
        playSound('success');
        showToast(result.charge
          ? `Charged ${formatMoney(result.charge)} & started ${result.slot_minutes}m slot`
          : `Started session for ${cust.name}`);
        renderLiveFloor(container);
      } catch (e) {
        showToast(e.message, true);
      }
    });
  });

  container.querySelectorAll('[data-action="pause"], [data-action="resume"], [data-action="extend"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const result = await apiPost('sessions.php', {
          action: btn.dataset.action,
          session_id: btn.dataset.sessionId,
        });
        const message = btn.dataset.action === 'pause' ? 'Session paused'
          : btn.dataset.action === 'resume' ? 'Session resumed'
            : `Added ${result.minutes} minutes to the prepaid slot`;
        showToast(message);
        renderLiveFloor(container);
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Session update failed', true);
      }
    });
  });

  container.querySelectorAll('[data-action="stop"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      alertedSlots.delete(id);
      try {
        const result = await apiPost('tables.php', { action: 'stop', id });
        showToast(`Session complete · charged ${formatMoney(result.charge)}`);
        renderLiveFloor(container);
      } catch (e) {
        showToast(e.message, true);
      }
    });
  });
}
