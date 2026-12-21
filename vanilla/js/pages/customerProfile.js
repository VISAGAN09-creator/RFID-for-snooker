import { apiGet } from '../data.js';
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

  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:16px;">
      <div>
        <a href="#/customers" class="btn btn-sm" style="margin-bottom:10px;">← Back to customers</a>
        <h2 style="font-size:24px;font-weight:700;">${escapeHtml(customer.name)}</h2>
        <div style="font-size:13px;color:var(--color-muted);">${escapeHtml(customer.phone || 'No phone')} · ${escapeHtml(customer.card_uid || 'No card linked')}</div>
      </div>
      <a class="btn btn-primary btn-sm" href="https://wa.me/${encodeURIComponent(String(customer.phone || '').replace(/\D/g, ''))}" target="_blank" rel="noopener noreferrer">WhatsApp customer</a>
    </div>
    <div class="grid-4" style="margin-bottom:16px;">
      <div class="card kpi-card"><span class="kpi-label">Wallet balance</span><strong class="kpi-value mono">${formatMoney(customer.balance)}</strong></div>
      <div class="card kpi-card"><span class="kpi-label">Lifetime spend</span><strong class="kpi-value mono">${formatMoney(customer.total_spent)}</strong></div>
      <div class="card kpi-card"><span class="kpi-label">Visits</span><strong class="kpi-value mono">${Number(customer.visits || 0)}</strong></div>
      <div class="card kpi-card"><span class="kpi-label">Loyalty tier</span><strong class="kpi-value">${escapeHtml(customer.tier)}</strong></div>
    </div>
    <div class="grid-2">
      <section class="card">
        <h3 style="margin-bottom:12px;">Customer details</h3>
        <p>Joined: ${escapeHtml(formatDateTime(customer.created_at))}</p>
        <p>Last visit: ${escapeHtml(formatDateTime(customer.last_visit_at))}</p>
        <p>Birthday: ${escapeHtml(customer.birthday || 'Not provided')}</p>
        <p>Average session: ${averageSession ? `${Math.round(averageSession)} minutes` : 'Not available'}</p>
        <p>Favorite table: ${escapeHtml(favoriteTable ? `${favoriteTable[0]} (${favoriteTable[1]} visits)` : 'No sessions yet')}</p>
        <p>Peak visit hour: ${escapeHtml(peakHour ? `${String(peakHour[0]).padStart(2, '0')}:00` : 'Not available')}</p>
        <p style="white-space:pre-wrap;">Notes: ${escapeHtml(customer.notes || 'None')}</p>
      </section>
      <section class="card">
        <h3 style="margin-bottom:12px;">Customer timeline</h3>
        ${timeline.length ? timeline.map((event) => `
          <div style="display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--color-rule);">
            <div>
              <strong>${escapeHtml(event.title)}</strong>
              <div style="font-size:12px;color:var(--color-muted);">${escapeHtml(event.detail || '')} · ${escapeHtml(formatDateTime(event.time))}</div>
            </div>
            ${event.amount === undefined ? '' : `<strong class="mono">${formatMoney(event.amount)}</strong>`}
          </div>
        `).join('') : '<p style="color:var(--color-muted);">No customer activity recorded.</p>'}
      </section>
      <section class="card">
        <h3 style="margin-bottom:12px;">Wallet & ledger</h3>
        ${data.ledger.length ? `<div class="table-wrap"><table class="data-table">
          <thead><tr><th>Time</th><th>Type</th><th>Amount</th><th>Balance</th><th>Note</th></tr></thead>
          <tbody>${data.ledger.map((entry) => `<tr>
            <td>${escapeHtml(formatDateTime(entry.time))}</td>
            <td>${escapeHtml(entry.type)}</td>
            <td class="mono">${formatMoney(entry.amount)}</td>
            <td class="mono">${formatMoney(entry.balance_after)}</td>
            <td>${escapeHtml(entry.note)}</td>
          </tr>`).join('')}</tbody>
        </table></div>` : '<p style="color:var(--color-muted);">No wallet transactions.</p>'}
      </section>
      <section class="card">
        <h3 style="margin-bottom:12px;">Session history</h3>
        ${data.sessions.length ? `<div class="table-wrap"><table class="data-table">
          <thead><tr><th>Table</th><th>Started</th><th>Duration</th><th>Charge</th></tr></thead>
          <tbody>${data.sessions.map((session) => `<tr>
            <td>${escapeHtml(session.table)}</td>
            <td>${escapeHtml(formatDateTime(session.started_at))}</td>
            <td>${Number(session.duration_min)} min</td>
            <td class="mono">${formatMoney(session.amount)}</td>
          </tr>`).join('')}</tbody>
        </table></div>` : '<p style="color:var(--color-muted);">No sessions.</p>'}
      </section>
      <section class="card">
        <h3 style="margin-bottom:12px;">Bookings & packages</h3>
        ${data.bookings.length ? `<div style="margin-bottom:12px;">${data.bookings.map((booking) => `
          <div style="padding:8px 0;border-bottom:1px solid var(--color-rule);">
            <strong>${escapeHtml(booking.table)}</strong> · ${escapeHtml(booking.time)} · ${escapeHtml(booking.status)}
          </div>`).join('')}</div>` : '<p style="color:var(--color-muted);">No bookings.</p>'}
        ${data.packages.length ? data.packages.map((pkg) => `
          <div style="padding:8px 0;border-top:1px solid var(--color-rule);">
            <strong>${escapeHtml(pkg.name)}</strong> · ${Number(pkg.hours_remaining)} hours · ${escapeHtml(pkg.status)}
          </div>`).join('') : '<p style="color:var(--color-muted);">No active packages.</p>'}
      </section>
    </div>
  `;
}
