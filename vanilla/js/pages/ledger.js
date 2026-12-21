import { apiGet, apiPost } from '../data.js';
import { escapeHtml, exportCsv, formatDateTime, formatMoney, showToast } from '../utils.js';

export async function renderLedger(container) {
  const [ledger, customers] = await Promise.all([
    apiGet('ledger.php'),
    apiGet('customers.php'),
  ]);
  let search = '';
  let type = '';
  let method = '';

  const draw = () => {
    const filtered = ledger.filter((entry) => {
      const matchesSearch = !search || `${entry.customer} ${entry.note}`.toLowerCase().includes(search.toLowerCase());
      return matchesSearch && (!type || entry.type === type) && (!method || entry.method === method);
    });
    container.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;gap:12px;flex-wrap:wrap;">
        <h3>Append-Only Wallet Ledger</h3>
        <button id="btn-export-ledger" class="btn btn-sm">Export filtered CSV</button>
      </div>
      <section class="card" style="margin-bottom:16px;">
        <h3 style="margin-bottom:12px;">Owner refund or balance adjustment</h3>
        <div class="grid-4" style="align-items:end;">
          <div class="field"><label>Customer</label><select id="ledger-customer" class="select">
            ${customers.map((customer) => `<option value="${escapeHtml(customer.id)}">${escapeHtml(customer.name)} · ${formatMoney(customer.balance)}</option>`).join('')}
          </select></div>
          <div class="field"><label>Action</label><select id="ledger-action-type" class="select">
            <option value="refund">Refund</option><option value="adjustment">Adjustment</option>
          </select></div>
          <div class="field"><label>Amount (₹; negative adjustment deducts)</label><input id="ledger-amount" class="input mono" type="number" step="0.01" value="100" /></div>
          <div class="field"><label>Reason (required)</label><input id="ledger-reason" class="input" maxlength="255" /></div>
        </div>
        <button id="btn-ledger-submit" class="btn btn-primary btn-sm">Record transaction</button>
      </section>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        <input id="ledger-search" class="input" style="max-width:320px;" placeholder="Search customer or note" value="${escapeHtml(search)}" />
        <select id="ledger-type-filter" class="select"><option value="">All transaction types</option>
          ${[...new Set(ledger.map((entry) => entry.type))].map((value) => `<option value="${escapeHtml(value)}" ${value === type ? 'selected' : ''}>${escapeHtml(value)}</option>`).join('')}
        </select>
        <select id="ledger-method-filter" class="select"><option value="">All methods</option>
          ${[...new Set(ledger.map((entry) => entry.method))].map((value) => `<option value="${escapeHtml(value)}" ${value === method ? 'selected' : ''}>${escapeHtml(value)}</option>`).join('')}
        </select>
        <span class="badge">${filtered.length} transactions</span>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Time</th><th>Customer</th><th>Type</th><th>Method</th><th>Amount</th><th>Balance After</th><th>Note</th></tr></thead>
          <tbody>
            ${filtered.map((entry) => `
              <tr>
                <td class="mono" style="font-size:12px;">${escapeHtml(formatDateTime(entry.time))}</td>
                <td><strong>${escapeHtml(entry.customer)}</strong></td>
                <td><span class="badge">${escapeHtml(entry.type)}</span></td>
                <td>${escapeHtml(entry.method)}</td>
                <td class="mono" style="color:${Number(entry.amount) >= 0 ? 'var(--color-ok)' : 'var(--color-bad)'};">
                  ${Number(entry.amount) >= 0 ? '+' : ''}${formatMoney(entry.amount)}
                </td>
                <td class="mono">${formatMoney(entry.balance_after)}</td>
                <td style="color:var(--color-muted);">${escapeHtml(entry.note)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    container.querySelector('#ledger-search').addEventListener('input', (event) => {
      search = event.target.value;
      draw();
      const input = container.querySelector('#ledger-search');
      input.focus();
      input.setSelectionRange(search.length, search.length);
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
    container.querySelector('#btn-ledger-submit').addEventListener('click', async (event) => {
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
        renderLedger(container);
      } catch (error) {
        button.disabled = false;
        showToast(error instanceof Error ? error.message : 'Could not record transaction', true);
      }
    });
  };
  draw();
}
