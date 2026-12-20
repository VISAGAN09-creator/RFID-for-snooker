import { apiGet, DEMO_STATE } from '../data.js';
import { escapeHtml, formatMoney } from '../utils.js';

export async function renderCustomers(container) {
  const customers = await apiGet('customers.php', DEMO_STATE.customers);
  let query = '';
  const draw = () => {
    const list = customers.filter((c) =>
      c.name.toLowerCase().includes(query.toLowerCase()) ||
      c.phone.includes(query) ||
      c.card_uid.toLowerCase().includes(query.toLowerCase())
    );
    container.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;gap:12px;">
        <input id="cust-search" class="input" style="max-width:340px;" placeholder="Search name, phone, or UID..." value="${escapeHtml(query)}" />
        <span class="badge">${list.length} Customers</span>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Phone</th>
              <th>Card UID</th>
              <th>Tier / Segment</th>
              <th>Visits</th>
              <th>Total Spent</th>
              <th>Balance</th>
            </tr>
          </thead>
          <tbody>
            ${list.map((c) => `
              <tr>
                <td><strong>${escapeHtml(c.name)}</strong></td>
                <td class="mono">${escapeHtml(c.phone)}</td>
                <td class="mono">${escapeHtml(c.card_uid)}</td>
                <td><span class="badge ${c.tier === 'VIP' ? 'badge-accent' : ''}">${escapeHtml(c.tier)}</span></td>
                <td class="mono">${c.visits}</td>
                <td class="mono">${formatMoney(c.total_spent)}</td>
                <td class="mono"><strong>${formatMoney(c.balance)}</strong></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
    const input = container.querySelector('#cust-search');
    input.addEventListener('input', (e) => {
      query = e.target.value;
      draw();
      const el = container.querySelector('#cust-search');
      el.focus();
      el.setSelectionRange(query.length, query.length);
    });
  };
  draw();
}
