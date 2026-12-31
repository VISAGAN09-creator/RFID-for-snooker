import { apiGet, apiPost } from '../data.js';
import { icon } from '../icons.js';
import { escapeHtml, exportCsv, formatDateTime, formatMoney, showToast } from '../utils.js';

export async function renderLedger(container) {
  const [ledger, customers] = await Promise.all([
    apiGet('ledger.php'),
    apiGet('customers.php'),
  ]);
  let search = '';
  let type = '';
  let method = '';
  let adjustmentOpen = false;

  const draw = () => {
    const filtered = ledger.filter((entry) => {
      const matchesSearch = !search || `${entry.customer} ${entry.note}`.toLowerCase().includes(search.toLowerCase());
      return matchesSearch && (!type || entry.type === type) && (!method || entry.method === method);
    });

    container.innerHTML = `
      <div class="page-head">
        <div>
          <h2>Wallet & Ledger</h2>
          <p class="page-sub">Append-only wallet history across top-ups, sessions, frames, canteen and adjustments.</p>
        </div>
        <div class="page-actions">
          <button type="button" id="btn-toggle-adj" class="btn btn-sm">${adjustmentOpen ? 'Hide Adjustment Form' : 'Owner Refund / Adjustment'}</button>
          <button type="button" id="btn-export-ledger" class="btn btn-sm">${icon('download', 14)} Export CSV</button>
        </div>
      </div>

      ${adjustmentOpen ? `
        <section class="panel" style="margin-bottom:var(--space-md);">
          <h3 class="panel-title">Owner Refund or Balance Adjustment</h3>
          <p class="panel-desc">Every manual adjustment requires an audit reason. Negative adjustments deduct from the wallet.</p>
          <div class="grid-4" style="align-items:end;">
            <div class="field"><label for="ledger-customer">Customer</label><select id="ledger-customer" class="select">
              ${customers.map((customer) => `<option value="${escapeHtml(customer.id)}">${escapeHtml(customer.name)} · ${formatMoney(customer.balance)}</option>`).join('')}
            </select></div>
            <div class="field"><label for="ledger-action-type">Action</label><select id="ledger-action-type" class="select">
              <option value="refund">Refund</option><option value="adjustment">Adjustment</option>
            </select></div>
            <div class="field"><label for="ledger-amount">Amount (₹)</label><input id="ledger-amount" class="input mono" type="number" step="0.01" value="100" /></div>
            <div class="field"><label for="ledger-reason">Reason (required)</label><input id="ledger-reason" class="input" maxlength="255" placeholder="e.g. Power outage refund" /></div>
          </div>
          <button type="button" id="btn-ledger-submit" class="btn btn-primary btn-sm">Record Transaction</button>
        </section>
      ` : ''}

      <div style="display:flex;gap:var(--space-xs);flex-wrap:wrap;align-items:center;justify-content:space-between;margin-bottom:var(--space-md);">
        <div style="display:flex;gap:var(--space-xs);flex-wrap:wrap;flex:1;">
          <input id="ledger-search" class="input" style="max-width:300px;" placeholder="Search customer or note…" value="${escapeHtml(search)}" />
          <select id="ledger-type-filter" class="select" style="width:auto;"><option value="">All types</option>
            ${[...new Set(ledger.map((entry) => entry.type))].map((value) => `<option value="${escapeHtml(value)}" ${value === type ? 'selected' : ''}>${escapeHtml(value)}</option>`).join('')}
          </select>
          <select id="ledger-method-filter" class="select" style="width:auto;"><option value="">All methods</option>
            ${[...new Set(ledger.map((entry) => entry.method))].map((value) => `<option value="${escapeHtml(value)}" ${value === method ? 'selected' : ''}>${escapeHtml(value)}</option>`).join('')}
          </select>
        </div>
        <span class="badge">${filtered.length} transactions</span>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Time</th>
              <th>Customer</th>
              <th>Type</th>
              <th>Method</th>
              <th>Amount</th>
              <th>Balance After</th>
              <th>Note</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.map((entry) => `
              <tr>
                <td class="mono" style="font-size:var(--text-xs);">${escapeHtml(formatDateTime(entry.time))}</td>
                <td><strong>${escapeHtml(entry.customer)}</strong></td>
                <td><span class="badge">${escapeHtml(entry.type)}</span></td>
                <td>${escapeHtml(entry.method)}</td>
                <td class="mono" style="color:${Number(entry.amount) >= 0 ? 'var(--color-ok)' : 'var(--color-bad)'};">
                  ${Number(entry.amount) >= 0 ? '+' : ''}${formatMoney(entry.amount)}
                </td>
                <td class="mono">${formatMoney(entry.balance_after)}</td>
                <td style="color:var(--color-muted);">${escapeHtml(entry.note)}</td>
              </tr>
            `).join('') || `<tr><td colspan="7" style="text-align:center;color:var(--color-muted);">No matching wallet transactions.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;

    container.querySelector('#btn-toggle-adj').addEventListener('click', () => {
      adjustmentOpen = !adjustmentOpen;
      draw();
    });

    container.querySelector('#ledger-search').addEventListener('input', (event) => {
      search = event.target.value;
      draw();
      const input = container.querySelector('#ledger-search');
      if (input) {
        input.focus();
        input.setSelectionRange(search.length, search.length);
      }
    });
    container.querySelector('#ledger-type-filter').addEventListener('change', (event) => {
      type = event.target.value;
      draw();
    });
    container.querySelector('#ledger-method-filter').addEventListener('change', (event) => {
      method = event.target.value;
      draw();
    });
    container.querySelector('#btn-export-ledger').addEventListener('click', () => {
      exportCsv('bs-academy-ledger.csv', filtered);
    });
    container.querySelector('#btn-ledger-submit')?.addEventListener('click', async (event) => {
      const button = event.currentTarget;
      const customerId = container.querySelector('#ledger-customer').value;
      const amount = Number(container.querySelector('#ledger-amount').value);
      const actionType = container.querySelector('#ledger-action-type').value;
      const reason = container.querySelector('#ledger-reason').value.trim();
      if (!reason || !Number.isFinite(amount) || amount === 0 || (actionType === 'refund' && amount < 0)) {
        return showToast('Enter a valid amount and reason. Refunds must be positive.', true);
      }
      button.disabled = true;
      try {
        await apiPost('ledger.php', { customer_id: customerId, amount, reason, type: actionType, actor: 'Owner' });
        showToast(`${actionType === 'refund' ? 'Refund' : 'Adjustment'} recorded`);
        void renderLedger(container);
      } catch (error) {
        button.disabled = false;
        showToast(error instanceof Error ? error.message : 'Could not record transaction', true);
      }
    });
  };

  draw();
}
