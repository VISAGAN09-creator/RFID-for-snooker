import { apiGet, apiPost, DEMO_STATE } from '../data.js';
import { escapeHtml, exportCsv, formatDateTime, formatDuration, formatMoney, showToast } from '../utils.js';

export async function renderOwnerDashboard(container) {
  const tables = await apiGet('tables.php', DEMO_STATE.tables);
  const ledger = await apiGet('ledger.php', DEMO_STATE.ledger);
  const audit = await apiGet('admin.php?type=audit', DEMO_STATE.audit);
  const customers = await apiGet('customers.php', DEMO_STATE.customers);

  const activeTables = tables.filter((t) => t.status === 'playing' || t.status === 'winner_stays');
  const totalWalletLiability = customers.reduce((sum, c) => sum + Number(c.balance || 0), 0);
  const upiToday = ledger.filter((l) => l.method === 'UPI' && Number(l.amount) > 0).reduce((s, l) => s + Number(l.amount), 0);
  const cashToday = ledger.filter((l) => l.method === 'Cash' && Number(l.amount) > 0).reduce((s, l) => s + Number(l.amount), 0);

  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:20px;flex-wrap:wrap;gap:12px;">
      <div>
        <div class="badge badge-accent" style="margin-bottom:6px;">OWNER REMOTE COMMAND</div>
        <h2 style="font-size:24px;font-weight:700;">Owner Dashboard</h2>
        <div style="font-size:13px;color:var(--color-muted);">Monitor live tables, collections, staff actions & control the club from anywhere</div>
      </div>
      <div style="display:flex;gap:8px;">
        <button id="btn-owner-export" class="btn btn-sm">Export Daily Close CSV</button>
        <button id="btn-owner-refresh" class="btn btn-primary btn-sm">↻ Refresh Live Data</button>
      </div>
    </div>

    <div class="grid-4" style="margin-bottom:20px;">
      <div class="card kpi-card">
        <span class="kpi-label">Active Tables Now</span>
        <span class="kpi-value mono">${activeTables.length} / ${tables.length}</span>
      </div>
      <div class="card kpi-card">
        <span class="kpi-label">UPI Collected</span>
        <span class="kpi-value mono" style="color:var(--color-ok);">${formatMoney(upiToday)}</span>
      </div>
      <div class="card kpi-card">
        <span class="kpi-label">Cash Collected</span>
        <span class="kpi-value mono">${formatMoney(cashToday)}</span>
      </div>
      <div class="card kpi-card">
        <span class="kpi-label">Total Wallet Liability</span>
        <span class="kpi-value mono">${formatMoney(totalWalletLiability)}</span>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:1.35fr 1fr;gap:20px;margin-bottom:20px;align-items:start;">
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <h3>Live Floor — Who Is Playing Now</h3>
          <span class="badge badge-ok">● ${activeTables.length} Active</span>
        </div>
        ${activeTables.length ? activeTables.map((t) => {
          const elapsedSec = t.started_at ? Math.floor((Date.now() - new Date(t.started_at).getTime()) / 1000) : 0;
          const bill = t.game_type === 'winner_stays'
            ? (Number(t.streak) || 1) * (Number(t.frame_rate) || 60)
            : Math.round((elapsedSec / 60) * (Number(t.rate_per_min) || 4));
          return `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 0;border-bottom:1px solid var(--color-rule);">
              <div>
                <div style="font-weight:600;">${escapeHtml(t.name)} · ${escapeHtml(t.player || '—')}</div>
                <div style="font-size:12px;color:var(--color-muted);">${escapeHtml(t.type)} · <span class="mono">${formatDuration(elapsedSec)}</span></div>
              </div>
              <div style="display:flex;align-items:center;gap:12px;">
                <span class="mono" style="font-weight:700;font-size:15px;">${formatMoney(bill)}</span>
                <button class="btn btn-danger btn-sm owner-stop-table" data-id="${t.id}">Force Stop</button>
              </div>
            </div>
          `;
        }).join('') : `<div style="color:var(--color-muted);font-size:13px;padding:12px 0;">No tables currently active.</div>`}
      </div>

      <div class="card">
        <h3 style="margin-bottom:14px;">Pricing & Table Rates</h3>
        <div style="display:flex;flex-direction:column;gap:10px;">
          ${tables.map((t) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:8px;border-bottom:1px solid var(--color-rule);">
              <div>
                <div style="font-weight:600;font-size:13px;">${escapeHtml(t.name)}</div>
                <div style="font-size:11px;color:var(--color-muted);">${t.game_type === 'winner_stays' ? 'Per Frame (₹)' : 'Per Minute (₹)'}</div>
              </div>
              <div style="display:flex;gap:6px;align-items:center;">
                <input type="number" class="input mono rate-input" data-id="${t.id}" value="${t.game_type === 'winner_stays' ? (t.frame_rate || 60) : (t.rate_per_min || 4)}" style="width:76px;padding:5px 8px;" />
                <button class="btn btn-sm save-rate-btn" data-id="${t.id}">Save</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <h3 style="margin-bottom:14px;">Owner Refund & Balance Adjustment</h3>
        <div class="field">
          <label>Customer</label>
          <select id="owner-adj-cust" class="select">
            ${customers.map((c) => `<option value="${c.id}">${escapeHtml(c.name)} (${formatMoney(c.balance)})</option>`).join('')}
          </select>
        </div>
        <div class="grid-2">
          <div class="field">
            <label>Amount (₹, negative to deduct)</label>
            <input id="owner-adj-amt" type="number" class="input mono" value="100" />
          </div>
          <div class="field">
            <label>Mandatory Reason</label>
            <input id="owner-adj-reason" type="text" class="input" placeholder="e.g. Refund for power cut" />
          </div>
        </div>
        <button id="btn-owner-adj" class="btn btn-primary btn-sm">Apply Adjustment</button>
      </div>

      <div class="card">
        <h3 style="margin-bottom:14px;">Recent Staff & System Audit</h3>
        ${audit.slice(0, 5).map((a) => `
          <div style="padding:10px 0;border-bottom:1px solid var(--color-rule);">
            <div style="display:flex;justify-content:space-between;font-size:13px;">
              <strong>${escapeHtml(a.actor)}</strong>
              <span class="mono" style="font-size:11px;color:var(--color-muted);">${escapeHtml(formatDateTime(a.time))}</span>
            </div>
            <div style="font-size:12px;color:var(--color-ink-2);">${escapeHtml(a.action)} — ${escapeHtml(a.detail)}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `;

  container.querySelector('#btn-owner-export').addEventListener('click', () => {
    exportCsv('owner-daily-close.csv', ledger);
  });

  container.querySelector('#btn-owner-adj').addEventListener('click', () => {
    const cid = container.querySelector('#owner-adj-cust').value;
    const amt = Number(container.querySelector('#owner-adj-amt').value || 0);
    const reason = container.querySelector('#owner-adj-reason').value.trim();
    if (!reason) return showToast('Mandatory reason is required for owner adjustments', true);
    const cust = DEMO_STATE.customers.find((c) => c.id === cid);
    if (!cust || amt === 0) return showToast('Enter a valid amount', true);
    cust.balance = Math.max(0, Number(cust.balance) + amt);
    DEMO_STATE.ledger.unshift({
      id: 'l' + Date.now(),
      time: new Date().toISOString(),
      customer: cust.name,
      type: 'adjustment',
      method: 'Owner',
      amount: amt,
      balance_after: cust.balance,
      note: reason,
    });
    DEMO_STATE.audit.unshift({
      id: 'a' + Date.now(),
      time: new Date().toISOString(),
      actor: 'Owner',
      action: `Balance adjustment (${formatMoney(amt)})`,
      detail: `${cust.name}: ${reason}`,
    });
    showToast(`Adjusted ${cust.name} by ${formatMoney(amt)}`);
    renderOwnerDashboard(container);
  });

  container.querySelectorAll('.save-rate-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      const val = Number(container.querySelector(`.rate-input[data-id="${id}"]`).value || 0);
      const t = DEMO_STATE.tables.find((x) => x.id === id);
      if (!t || val <= 0) return showToast('Enter a valid rate', true);
      if (t.game_type === 'winner_stays') t.frame_rate = val;
      else t.rate_per_min = val;
      DEMO_STATE.audit.unshift({
        id: 'a' + Date.now(),
        time: new Date().toISOString(),
        actor: 'Owner',
        action: `Updated ${t.name} rate`,
        detail: `New rate: ₹${val}`,
      });
      showToast(`Updated ${t.name} rate to ₹${val}`);
      renderOwnerDashboard(container);
    });
  });

  container.querySelector('#btn-owner-refresh').addEventListener('click', () => {
    renderOwnerDashboard(container);
    showToast('Owner dashboard refreshed');
  });

  container.querySelectorAll('.owner-stop-table').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiPost('tables.php', { action: 'stop', id: btn.dataset.id });
        showToast('Table stopped remotely');
        renderOwnerDashboard(container);
      } catch (e) {
        showToast(e.message, true);
      }
    });
  });
}
