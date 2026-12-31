import { apiGet } from '../data.js';
import { icon } from '../icons.js';
import { escapeHtml, formatMoney } from '../utils.js';

export async function renderCustomers(container) {
  const customers = await apiGet('customers.php');
  let query = '';
  let segment = '';

  const segments = [...new Set(customers.map((customer) => customer.segment || customer.tier).filter(Boolean))];

  const draw = () => {
    const list = customers.filter((customer) => {
      const search = `${customer.name} ${customer.phone || ''} ${customer.card_uid || ''}`.toLowerCase();
      return search.includes(query.toLowerCase()) && (!segment || (customer.segment || customer.tier) === segment);
    });

    container.innerHTML = `
      <div class="page-head">
        <div>
          <h2>Customers</h2>
          <p class="page-sub">Member directory, loyalty segments and wallet balances.</p>
        </div>
        <div class="page-actions">
          <a href="#/counter" class="btn btn-primary btn-sm">${icon('userPlus', 14)} New Customer</a>
        </div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:var(--space-md);gap:var(--space-sm);flex-wrap:wrap;">
        <div style="display:flex;gap:var(--space-xs);flex-wrap:wrap;flex:1;">
          <input id="cust-search" class="input" style="max-width:340px;" placeholder="Search name, phone, or UID…" value="${escapeHtml(query)}" />
          <select id="cust-segment" class="select" style="width:auto;">
            <option value="">All segments</option>
            ${segments.map((value) => `<option value="${escapeHtml(value)}" ${value === segment ? 'selected' : ''}>${escapeHtml(value)}</option>`).join('')}
          </select>
        </div>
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
            ${list.map((customer) => `
              <tr>
                <td><a href="#/customer/${encodeURIComponent(customer.id)}" style="text-decoration:underline;text-decoration-color:var(--color-rule-2);"><strong>${escapeHtml(customer.name)}</strong></a></td>
                <td class="mono">${escapeHtml(customer.phone || '—')}</td>
                <td class="mono">${escapeHtml(customer.card_uid || '—')}</td>
                <td><span class="badge ${customer.tier === 'VIP' ? 'badge-accent' : ''}">${escapeHtml(customer.tier)} · ${escapeHtml(customer.segment)}</span></td>
                <td class="mono">${Number(customer.visits || 0)}</td>
                <td class="mono">${formatMoney(customer.total_spent)}</td>
                <td class="mono"><strong>${formatMoney(customer.balance)}</strong></td>
              </tr>
            `).join('') || `<tr><td colspan="7" style="text-align:center;color:var(--color-muted);">No matching customers.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;

    container.querySelector('#cust-search').addEventListener('input', (event) => {
      query = event.target.value;
      draw();
      const input = container.querySelector('#cust-search');
      if (input) {
        input.focus();
        input.setSelectionRange(query.length, query.length);
      }
    });
    container.querySelector('#cust-segment').addEventListener('change', (event) => {
      segment = event.target.value;
      draw();
    });
  };
  draw();
}
