import { apiGet, DEMO_STATE } from '../data.js';
import { escapeHtml, exportCsv, formatDateTime, formatMoney } from '../utils.js';

export async function renderLedger(container) {
  const ledger = await apiGet('ledger.php', DEMO_STATE.ledger);
  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
      <h3>Append-Only Wallet Ledger</h3>
      <button id="btn-export-ledger" class="btn btn-sm">Export CSV</button>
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
          ${ledger.map((l) => `
            <tr>
              <td class="mono" style="font-size:12px;">${escapeHtml(formatDateTime(l.time))}</td>
              <td><strong>${escapeHtml(l.customer)}</strong></td>
              <td><span class="badge">${escapeHtml(l.type)}</span></td>
              <td>${escapeHtml(l.method)}</td>
              <td class="mono" style="color:${Number(l.amount) >= 0 ? 'var(--color-ok)' : 'var(--color-bad)'};">
                ${Number(l.amount) >= 0 ? '+' : ''}${formatMoney(l.amount)}
              </td>
              <td class="mono">${formatMoney(l.balance_after)}</td>
              <td style="color:var(--color-muted);">${escapeHtml(l.note)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  container.querySelector('#btn-export-ledger').addEventListener('click', () => {
    exportCsv('bs-academy-ledger.csv', ledger);
  });
}
