import { apiGet, apiPost } from '../data.js';
import { icon } from '../icons.js';
import { escapeHtml, formatMoney, showToast } from '../utils.js';

export async function renderCustomers(container) {
  const [customers, packages] = await Promise.all([
    apiGet('customers.php'),
    apiGet('packages.php'),
  ]);
  let query = '';
  let segment = '';
  let marketingOpen = false;
  let packageOpen = false;

  const segments = [...new Set(customers.map((customer) => customer.segment || customer.tier).filter(Boolean))];
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const dormant = customers.filter((customer) => {
    if (!customer.last_visit_at) return true;
    return (now - new Date(customer.last_visit_at.replace(' ', 'T'))) / 86400000 > 45;
  });
  const birthdays = customers.filter((customer) => {
    if (!customer.birthday) return false;
    const [, month, day] = customer.birthday.split('-').map(Number);
    const birthday = new Date(now.getFullYear(), month - 1, day);
    if (birthday < now) birthday.setFullYear(now.getFullYear() + 1);
    return (birthday - now) / 86400000 <= 10;
  });
  const top10 = [...customers]
    .sort((a, b) => Number(b.total_spent) - Number(a.total_spent))
    .slice(0, 10);

  const whatsapp = (customer, message) => {
    const phone = String(customer.phone || '').replace(/\D/g, '');
    if (!phone) return '';
    return `https://wa.me/${encodeURIComponent(phone)}?text=${encodeURIComponent(message)}`;
  };

  const draw = () => {
    const list = customers.filter((customer) => {
      const search = `${customer.name} ${customer.phone || ''} ${customer.card_uid || ''}`.toLowerCase();
      return search.includes(query.toLowerCase()) && (!segment || (customer.segment || customer.tier) === segment);
    });

    container.innerHTML = `
      <div class="page-head">
        <div>
          <h2>Customers</h2>
          <p class="page-sub">Member directory, loyalty segments, package sales and outreach lists.</p>
        </div>
        <div class="page-actions">
          <button type="button" id="btn-toggle-pkg" class="btn btn-sm">${packageOpen ? 'Hide Package Sale' : 'Sell Package'}</button>
          <button type="button" id="btn-marketing" class="btn btn-sm">${marketingOpen ? 'Hide Marketing' : 'Marketing Tools'}</button>
          <a href="#/counter" class="btn btn-primary btn-sm">${icon('userPlus', 14)} New Customer</a>
        </div>
      </div>

      ${packageOpen ? `
        <section class="panel" style="margin-bottom:var(--space-md);">
          <h3 class="panel-title">Sell Customer Package</h3>
          <p class="panel-desc">Debits the selected member's wallet and activates prepaid package hours.</p>
          <div style="display:flex;gap:var(--space-sm);align-items:end;flex-wrap:wrap;">
            <div class="field" style="min-width:220px;margin:0;flex:1;">
              <label for="package-customer">Customer</label>
              <select id="package-customer" class="select">
                ${customers.map((customer) => `<option value="${escapeHtml(customer.id)}">${escapeHtml(customer.name)} · ${formatMoney(customer.balance)}</option>`).join('')}
              </select>
            </div>
            <div class="field" style="min-width:220px;margin:0;flex:1;">
              <label for="package-choice">Package</label>
              <select id="package-choice" class="select">
                ${packages.map((pkg) => `<option value="${escapeHtml(pkg.id)}">${escapeHtml(pkg.name)} · ${Number(pkg.hours)}h · ${formatMoney(pkg.price)}</option>`).join('')}
              </select>
            </div>
            <button type="button" id="btn-sell-package" class="btn btn-primary" ${!packages.length || !customers.length ? 'disabled' : ''}>Sell from Wallet</button>
          </div>
        </section>
      ` : ''}

      ${marketingOpen ? `
        <section class="panel" style="margin-bottom:var(--space-md);" aria-label="Marketing tools">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:var(--space-md);">
            <h3>Marketing & Retention Lists</h3>
            <button type="button" id="btn-close-marketing" class="btn btn-sm">Close</button>
          </div>
          <div class="grid-3">
            <div>
              <strong>Win-back (${dormant.length})</strong>
              <p style="font-size:var(--text-xs);color:var(--color-muted);margin-bottom:var(--space-xs);">No visit in 45+ days</p>
              ${dormant.map((customer) => {
                const url = whatsapp(customer, `Hi ${customer.name}! We miss you at the club. Your table is waiting, come play this week.`);
                return `<div class="receipt-row">
                  <span>${escapeHtml(customer.name)}</span>
                  ${url ? `<a class="btn btn-sm" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>` : '<span class="badge">No phone</span>'}
                </div>`;
              }).join('') || `<p style="font-size:var(--text-xs);color:var(--color-muted);">No dormant members.</p>`}
            </div>
            <div>
              <strong>Birthdays (${birthdays.length})</strong>
              <p style="font-size:var(--text-xs);color:var(--color-muted);margin-bottom:var(--space-xs);">Today and the next 10 days</p>
              ${birthdays.map((customer) => {
                const url = whatsapp(customer, `Happy birthday ${customer.name}! We hope to see you at the club this week.`);
                return `<div class="receipt-row">
                  <span>${escapeHtml(customer.name)}</span>
                  ${url ? `<a class="btn btn-sm" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>` : '<span class="badge">No phone</span>'}
                </div>`;
              }).join('') || `<p style="font-size:var(--text-xs);color:var(--color-muted);">No upcoming birthdays.</p>`}
            </div>
            <div>
              <strong>Top 10 Spenders</strong>
              <p style="font-size:var(--text-xs);color:var(--color-muted);margin-bottom:var(--space-xs);">By lifetime wallet spend</p>
              ${top10.map((customer, index) => `<div class="receipt-row">
                <span>${index + 1}. ${escapeHtml(customer.name)}</span>
                <strong class="mono">${formatMoney(customer.total_spent)}</strong>
              </div>`).join('')}
            </div>
          </div>
        </section>
      ` : ''}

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
    container.querySelector('#btn-toggle-pkg').addEventListener('click', () => {
      packageOpen = !packageOpen;
      draw();
    });
    container.querySelector('#btn-marketing').addEventListener('click', () => {
      marketingOpen = !marketingOpen;
      draw();
    });
    container.querySelector('#btn-close-marketing')?.addEventListener('click', () => {
      marketingOpen = false;
      draw();
    });
    container.querySelector('#btn-sell-package')?.addEventListener('click', async () => {
      try {
        await apiPost('packages.php', {
          customer_id: container.querySelector('#package-customer').value,
          package_id: container.querySelector('#package-choice').value,
        });
        showToast('Package sold and wallet charged');
        void renderCustomers(container);
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Package sale failed', true);
      }
    });
  };
  draw();
}
