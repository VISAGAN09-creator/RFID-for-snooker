import { apiGet } from '../data.js';
import { escapeHtml, formatDateTime, formatMoney } from '../utils.js';

export async function renderSessions(container) {
  const sessions = await apiGet('sessions.php');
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
            <th></th>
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
              <td><button class="btn btn-sm session-details" data-id="${escapeHtml(s.id)}">Details</button></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
  const modal = document.getElementById('modal-root');
  container.querySelectorAll('.session-details').forEach((button) => {
    button.addEventListener('click', () => {
      const session = sessions.find((item) => item.id === button.dataset.id);
      if (!session || !modal) return;
      modal.innerHTML = `
        <div class="modal-backdrop" id="session-details-backdrop">
          <section class="modal-box" role="dialog" aria-modal="true" aria-labelledby="session-details-title">
            <div class="modal-header">
              <h3 id="session-details-title">${escapeHtml(session.table)} · ${escapeHtml(session.customer)}</h3>
              <button class="btn btn-sm" id="session-details-close" aria-label="Close">✕</button>
            </div>
            <p>Started: ${escapeHtml(formatDateTime(session.started_at))}</p>
            <p>Ended: ${escapeHtml(formatDateTime(session.ended_at))}</p>
            <p>Duration: ${Number(session.duration_min)} minutes</p>
            <p>Pricing: ${Number(session.slot_minutes) > 0
              ? `${Number(session.slot_minutes)} minute prepaid slot`
              : `${formatMoney(session.pricing_rate)} per minute`}</p>
            <p>Final charge: <strong>${formatMoney(session.amount)}</strong></p>
          </section>
        </div>
      `;
      const close = () => { modal.innerHTML = ''; };
      modal.querySelector('#session-details-close').addEventListener('click', close);
      modal.querySelector('#session-details-backdrop').addEventListener('click', (event) => {
        if (event.target.id === 'session-details-backdrop') close();
      });
    });
  });
}
