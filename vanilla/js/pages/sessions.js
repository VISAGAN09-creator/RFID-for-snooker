import { apiGet, DEMO_STATE } from '../data.js';
import { escapeHtml, formatDateTime, formatMoney } from '../utils.js';

export async function renderSessions(container) {
  const sessions = await apiGet('sessions.php', DEMO_STATE.sessions);
  container.innerHTML = `
    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>Table</th>
            <th>Customer</th>
            <th>Game Type</th>
            <th>Started</th>
            <th>Duration</th>
            <th>Amount</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${sessions.map((s) => `
            <tr>
              <td><strong>${escapeHtml(s.table)}</strong></td>
              <td>${escapeHtml(s.customer)}</td>
              <td>${escapeHtml(s.game_type)}</td>
              <td class="mono" style="font-size:12px;">${escapeHtml(formatDateTime(s.started_at))}</td>
              <td class="mono">${s.duration_min} min</td>
              <td class="mono"><strong>${formatMoney(s.amount)}</strong></td>
              <td><span class="badge ${s.status === 'active' ? 'badge-ok' : ''}">${escapeHtml(s.status.toUpperCase())}</span></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}
