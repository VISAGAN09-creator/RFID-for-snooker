import { apiGet, apiPost, DEMO_STATE } from '../data.js';
import { icon } from '../icons.js';
import { escapeHtml, exportCsv, formatDateTime, formatDuration, formatMoney, showToast } from '../utils.js';

export async function renderOwnerDashboard(container) {
  const [tables, ledger, audit, customers] = await Promise.all([
    apiGet('tables.php'),
    apiGet('ledger.php'),
    apiGet('admin.php?type=audit'),
    apiGet('customers.php'),
  ]);
  DEMO_STATE.audit = audit;

  const activeTables = tables.filter((t) => t.status === 'playing' || t.status === 'winner_stays');
  const totalWalletLiability = customers.reduce((sum, c) => sum + Number(c.balance || 0), 0);
  const upiToday = ledger.filter((l) => l.method === 'UPI' && Number(l.amount) > 0).reduce((s, l) => s + Number(l.amount), 0);
  const cashToday = ledger.filter((l) => l.method === 'Cash' && Number(l.amount) > 0).reduce((s, l) => s + Number(l.amount), 0);

  container.innerHTML = `
    <div class="page-head">
      <div>
        <h2>Owner Dashboard</h2>
        <p class="page-sub">Monitor live tables, collections, staff audit actions and manage rates remotely.</p>
      </div>
      <div class="page-actions">
        <button type="button" id="btn-owner-export" class="btn btn-sm">${icon('download', 14)} Export Daily Close CSV</button>
        <button type="button" id="btn-owner-refresh" class="btn btn-primary btn-sm">${icon('refresh', 14)} Refresh Live Data</button>
      </div>
    </div>

    <div class="kpi-strip">
      <div class="kpi-cell">
        <span class="kpi-label">Active Tables Now</span>
        <span class="kpi-value mono">${activeTables.length} / ${tables.length}</span>
      </div>
      <div class="kpi-cell">
        <span class="kpi-label">UPI Collected</span>
        <span class="kpi-value mono" style="color:var(--color-ok);">${formatMoney(upiToday)}</span>
      </div>
      <div class="kpi-cell">
        <span class="kpi-label">Cash Collected</span>
        <span class="kpi-value mono">${formatMoney(cashToday)}</span>
      </div>
      <div class="kpi-cell">
        <span class="kpi-label">Total Wallet Liability</span>
        <span class="kpi-value mono">${formatMoney(totalWalletLiability)}</span>
      </div>
    </div>

    <div class="split-workbench" style="margin-bottom:var(--space-md);">
      <section class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:var(--space-sm);">
          <h3>Live Floor</h3>
          <span class="badge ${activeTables.length ? 'badge-ok' : ''}">${activeTables.length} Active</span>
        </div>
        ${activeTables.length ? activeTables.map((t) => {
          const elapsedSec = t.started_at ? Math.floor((Date.now() - new Date(t.started_at).getTime()) / 1000) : 0;
          const bill = t.game_type === 'winner_stays'
            ? (Number(t.streak) || 1) * (Number(t.frame_rate) || 60)
            : Math.round((elapsedSec / 60) * (Number(t.rate_per_min) || 4));
          return `
            <div class="receipt-row" style="align-items:center;">
              <div>
                <div style="font-weight:600;">${escapeHtml(t.name)} · ${escapeHtml(t.player || '—')}</div>
                <div style="font-size:var(--text-xs);color:var(--color-muted);">${escapeHtml(t.type)} · <span class="mono">${formatDuration(elapsedSec)}</span></div>
              </div>
              <div style="display:flex;align-items:center;gap:var(--space-sm);">
                <span class="mono" style="font-weight:600;">${formatMoney(bill)}</span>
                <button type="button" class="btn btn-danger btn-sm owner-stop-table" data-id="${escapeHtml(t.id)}">Force Stop</button>
              </div>
            </div>
          `;
        }).join('') : `<p style="color:var(--color-muted);font-size:var(--text-sm);">No tables currently active.</p>`}
      </section>

      <section class="panel">
        <h3 style="margin-bottom:var(--space-sm);">Pricing & Table Rates</h3>
        <div style="display:flex;flex-direction:column;gap:var(--space-xs);">
          ${tables.map((t) => `
            <div class="receipt-row" style="align-items:center;">
              <div>
                <div style="font-weight:600;font-size:var(--text-sm);">${escapeHtml(t.name)}</div>
                <div style="font-size:var(--text-xs);color:var(--color-muted);">${t.game_type === 'winner_stays' ? 'Per Frame (₹)' : 'Per Minute (₹)'}</div>
              </div>
              <div style="display:flex;gap:var(--space-xs);align-items:center;">
                <input type="number" class="input mono rate-input" data-id="${escapeHtml(t.id)}" value="${t.game_type === 'winner_stays' ? (t.frame_rate || 60) : (t.rate_per_min || 4)}" style="width:84px;" />
                <button type="button" class="btn btn-sm save-rate-btn" data-id="${escapeHtml(t.id)}">Save</button>
              </div>
            </div>
          `).join('')}
        </div>
      </section>
    </div>

    <div class="grid-2">
      <section class="panel">
        <h3 style="margin-bottom:var(--space-sm);">Owner Refund & Balance Adjustment</h3>
        <div class="field">
          <label for="owner-adj-cust">Customer</label>
          <select id="owner-adj-cust" class="select">
            ${customers.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)} (${formatMoney(c.balance)})</option>`).join('')}
          </select>
        </div>
        <div class="grid-2">
          <div class="field">
            <label for="owner-adj-amt">Amount (₹, negative to deduct)</label>
            <input id="owner-adj-amt" type="number" class="input mono" value="100" />
          </div>
          <div class="field">
            <label for="owner-adj-reason">Mandatory Reason</label>
            <input id="owner-adj-reason" type="text" class="input" placeholder="e.g. Refund for power cut" />
          </div>
        </div>
        <button type="button" id="btn-owner-adj" class="btn btn-primary btn-sm">Apply Adjustment</button>
      </section>

      <section class="panel">
        <h3 style="margin-bottom:var(--space-sm);">Recent Staff & System Audit</h3>
        ${audit.slice(0, 5).map((a) => `
          <div class="receipt-row" style="flex-direction:column;gap:var(--space-3xs);">
            <div style="display:flex;justify-content:space-between;font-size:var(--text-sm);">
              <strong>${escapeHtml(a.actor)}</strong>
              <span class="mono" style="font-size:var(--text-xs);color:var(--color-muted);">${escapeHtml(formatDateTime(a.time))}</span>
            </div>
            <div style="font-size:var(--text-xs);color:var(--color-muted);">${escapeHtml(a.action)} — ${escapeHtml(a.detail)}</div>
          </div>
        `).join('')}
      </section>
    </div>
  `;

  container.querySelector('#btn-owner-export').addEventListener('click', () => {
    exportCsv('owner-daily-close.csv', ledger);
  });

  container.querySelector('#btn-owner-adj').addEventListener('click', async () => {
    const cid = container.querySelector('#owner-adj-cust').value;
    const amt = Number(container.querySelector('#owner-adj-amt').value || 0);
    const reason = container.querySelector('#owner-adj-reason').value.trim();
    if (!reason) return showToast('Mandatory reason is required for owner adjustments', true);
    const cust = customers.find((c) => c.id === cid);
    if (!cust || amt === 0) return showToast('Enter a valid amount', true);
    try {
      await apiPost('ledger.php', { customer_id: cid, amount: amt, reason, actor: 'Owner' });
      showToast(`Adjusted ${cust.name} by ${formatMoney(amt)}`);
      void renderOwnerDashboard(container);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Adjustment failed', true);
    }
  });

  container.querySelectorAll('.save-rate-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      const val = Number(container.querySelector(`.rate-input[data-id="${id}"]`).value || 0);
      const t = tables.find((x) => x.id === id);
      if (!t || val <= 0) return showToast('Enter a valid rate', true);
      try {
        await apiPost('tables.php', {
          action: 'configure',
          id,
          name: t.name,
          type: t.type,
          rate_per_min: t.game_type === 'winner_stays' ? t.rate_per_min : val,
          frame_rate: t.game_type === 'winner_stays' ? val : t.frame_rate,
        });
        showToast(`Updated ${t.name} rate to ₹${val}`);
        void renderOwnerDashboard(container);
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Could not update table rate', true);
      }
    });
  });

  container.querySelector('#btn-owner-refresh').addEventListener('click', () => {
    void renderOwnerDashboard(container);
    showToast('Owner dashboard refreshed');
  });

  container.querySelectorAll('.owner-stop-table').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiPost('tables.php', { action: 'stop', id: btn.dataset.id });
        showToast('Table stopped remotely');
        void renderOwnerDashboard(container);
      } catch (e) {
        showToast(e instanceof Error ? e.message : 'Could not stop table', true);
      }
    });
  });
}
