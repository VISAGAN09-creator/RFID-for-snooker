import { apiGet } from '../data.js';
import { icon } from '../icons.js';
import { openTopupModal } from '../topupModal.js';
import { escapeHtml, formatDateTime, formatMoney } from '../utils.js';

export async function renderCustomerProfile(container) {
  const id = decodeURIComponent(location.hash.slice('#/customer/'.length));
  if (!id) throw new Error('Customer id is missing from the route.');
  const data = await apiGet(`customers.php?id=${encodeURIComponent(id)}`);
  const customer = data.customer;
  const completedSessions = data.sessions.filter((session) => session.status === 'completed');
  const tableVisits = new Map();
  const hourVisits = new Map();
  completedSessions.forEach((session) => {
    tableVisits.set(session.table, (tableVisits.get(session.table) || 0) + 1);
    const hour = new Date(session.started_at).getHours();
    hourVisits.set(hour, (hourVisits.get(hour) || 0) + 1);
  });
  const favoriteTable = [...tableVisits.entries()].sort((a, b) => b[1] - a[1])[0];
  const peakHour = [...hourVisits.entries()].sort((a, b) => b[1] - a[1])[0];
  const averageSession = completedSessions.length
    ? completedSessions.reduce((total, session) => total + Number(session.duration_min), 0) / completedSessions.length
    : 0;

  const timeline = [
    ...data.ledger.map((entry) => ({
      time: entry.time,
      title: `Wallet ${entry.type}`,
      detail: entry.note,
      amount: Number(entry.amount),
    })),
    ...data.sessions.map((session) => ({
      time: session.started_at,
      title: `${session.game_type} session · ${session.table}`,
      detail: `${Number(session.duration_min)} min · ${session.status}`,
      amount: -Number(session.amount),
    })),
    ...data.bookings.map((booking) => ({
      time: booking.starts_at || booking.created_at,
      title: `Booking · ${booking.table}`,
      detail: booking.status,
    })),
    ...data.sales.map((sale) => ({
      time: sale.sold_at,
      title: `Canteen · ${sale.product_name}`,
      detail: `${Number(sale.quantity)} × ${sale.method}`,
      amount: -Number(sale.total),
    })),
    ...data.packages.map((pkg) => ({
      time: pkg.purchased_at,
      title: `Package · ${pkg.name}`,
      detail: `${Number(pkg.hours_remaining)} hours · ${pkg.status}`,
    })),
  ].sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime()).slice(0, 30);

  const phoneClean = String(customer.phone || '').replace(/\D/g, '');

  container.innerHTML = `
    <div style="margin-bottom:var(--space-sm);">
      <a href="#/customers" class="btn btn-sm">${icon('arrowLeft', 14)} Back to customers</a>
    </div>

    <div class="page-head">
      <div>
        <h2>${escapeHtml(customer.name)}</h2>
        <p class="page-sub">${escapeHtml(customer.phone || 'No phone')} · Card: <span class="mono">${escapeHtml(customer.card_uid || 'Unassigned')}</span></p>
      </div>
      <div class="page-actions">
        <button type="button" id="btn-profile-topup" class="btn btn-primary btn-sm">${icon('wallet', 14)} Top Up</button>
        ${customer.card_uid ? `<a href="#/counter?uid=${encodeURIComponent(customer.card_uid)}" class="btn btn-sm">${icon('rfid', 14)} Check Card in Counter</a>` : ''}
        ${phoneClean ? `<a class="btn btn-sm" href="https://wa.me/${encodeURIComponent(phoneClean)}" target="_blank" rel="noopener noreferrer">WhatsApp Customer</a>` : ''}
      </div>
    </div>

    <div class="kpi-strip">
      <div class="kpi-cell"><span class="kpi-label">Wallet Balance</span><span class="kpi-value mono">${formatMoney(customer.balance)}</span></div>
      <div class="kpi-cell"><span class="kpi-label">Lifetime Spend</span><span class="kpi-value mono">${formatMoney(customer.total_spent)}</span></div>
      <div class="kpi-cell"><span class="kpi-label">Visits</span><span class="kpi-value mono">${Number(customer.visits || 0)}</span></div>
      <div class="kpi-cell"><span class="kpi-label">Loyalty Tier</span><span class="kpi-value">${escapeHtml(customer.tier)}</span></div>
    </div>

    <div class="grid-2">
      <section class="panel">
        <h3 style="margin-bottom:var(--space-sm);">Member Details</h3>
        <div class="receipt-row"><span>Joined</span><span>${escapeHtml(formatDateTime(customer.created_at))}</span></div>
        <div class="receipt-row"><span>Last visit</span><span>${escapeHtml(formatDateTime(customer.last_visit_at))}</span></div>
        <div class="receipt-row"><span>Birthday</span><span>${escapeHtml(customer.birthday || 'Not provided')}</span></div>
        <div class="receipt-row"><span>Average session</span><span>${averageSession ? `${Math.round(averageSession)} minutes` : 'Not available'}</span></div>
        <div class="receipt-row"><span>Favorite table</span><span>${escapeHtml(favoriteTable ? `${favoriteTable[0]} (${favoriteTable[1]} visits)` : 'No sessions yet')}</span></div>
        <div class="receipt-row"><span>Peak visit hour</span><span>${escapeHtml(peakHour ? `${String(peakHour[0]).padStart(2, '0')}:00` : 'Not available')}</span></div>
        <div style="margin-top:var(--space-sm);font-size:var(--text-sm);color:var(--color-muted);white-space:pre-wrap;">Notes: ${escapeHtml(customer.notes || 'None')}</div>
      </section>

      <section class="panel">
        <h3 style="margin-bottom:var(--space-sm);">Activity Timeline</h3>
        <div style="max-height:300px;overflow-y:auto;">
          ${timeline.length ? timeline.map((event) => `
            <div class="receipt-row">
              <div>
                <strong>${escapeHtml(event.title)}</strong>
                <div style="font-size:var(--text-xs);color:var(--color-muted);">${escapeHtml(event.detail || '')} · ${escapeHtml(formatDateTime(event.time))}</div>
              </div>
              ${event.amount === undefined ? '' : `<strong class="mono">${formatMoney(event.amount)}</strong>`}
            </div>
          `).join('') : '<p style="color:var(--color-muted);font-size:var(--text-sm);">No customer activity recorded.</p>'}
        </div>
      </section>

      <section class="panel">
        <h3 style="margin-bottom:var(--space-sm);">Wallet & Ledger</h3>
        ${data.ledger.length ? `<div class="table-wrap"><table class="data-table">
          <thead><tr><th>Time</th><th>Type</th><th>Amount</th><th>Balance</th><th>Note</th></tr></thead>
          <tbody>${data.ledger.map((entry) => `<tr>
            <td class="mono" style="font-size:var(--text-xs);">${escapeHtml(formatDateTime(entry.time))}</td>
            <td><span class="badge">${escapeHtml(entry.type)}</span></td>
            <td class="mono">${formatMoney(entry.amount)}</td>
            <td class="mono">${formatMoney(entry.balance_after)}</td>
            <td>${escapeHtml(entry.note)}</td>
          </tr>`).join('')}</tbody>
        </table></div>` : '<p style="color:var(--color-muted);font-size:var(--text-sm);">No wallet transactions.</p>'}
      </section>

      <section class="panel">
        <h3 style="margin-bottom:var(--space-sm);">Session History</h3>
        ${data.sessions.length ? `<div class="table-wrap"><table class="data-table">
          <thead><tr><th>Table</th><th>Started</th><th>Duration</th><th>Charge</th></tr></thead>
          <tbody>${data.sessions.map((session) => `<tr>
            <td><strong>${escapeHtml(session.table)}</strong></td>
            <td class="mono" style="font-size:var(--text-xs);">${escapeHtml(formatDateTime(session.started_at))}</td>
            <td class="mono">${Number(session.duration_min)} min</td>
            <td class="mono">${formatMoney(session.amount)}</td>
          </tr>`).join('')}</tbody>
        </table></div>` : '<p style="color:var(--color-muted);font-size:var(--text-sm);">No sessions.</p>'}
      </section>

      <section class="panel" style="grid-column:1 / -1;">
        <h3 style="margin-bottom:var(--space-sm);">Bookings & Packages</h3>
        ${data.bookings.length ? `<div style="margin-bottom:var(--space-sm);">${data.bookings.map((booking) => `
          <div class="receipt-row">
            <span><strong>${escapeHtml(booking.table)}</strong> · ${escapeHtml(booking.time)}</span>
            <span class="badge">${escapeHtml(booking.status)}</span>
          </div>`).join('')}</div>` : '<p style="color:var(--color-muted);font-size:var(--text-sm);margin-bottom:var(--space-xs);">No bookings.</p>'}
        ${data.packages.length ? data.packages.map((pkg) => `
          <div class="receipt-row">
            <span><strong>${escapeHtml(pkg.name)}</strong> · ${Number(pkg.hours_remaining)} hours</span>
            <span class="badge badge-ok">${escapeHtml(pkg.status)}</span>
          </div>`).join('') : '<p style="color:var(--color-muted);font-size:var(--text-sm);">No active packages.</p>'}
      </section>
    </div>
  `;

  container.querySelector('#btn-profile-topup')?.addEventListener('click', () => {
    void openTopupModal(customer, async () => {
      await renderCustomerProfile(container);
    });
  });
}
