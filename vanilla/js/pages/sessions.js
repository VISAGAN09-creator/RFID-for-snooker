import { apiGet } from '../data.js';
import { icon } from '../icons.js';
import { escapeHtml, exportCsv, formatDateTime, formatMoney } from '../utils.js';

export async function renderSessions(container) {
  const sessions = await apiGet('sessions.php');
  let query = '';
  let statusFilter = '';

  const draw = () => {
    const filtered = sessions.filter((s) => {
      const matchSearch = !query || `${s.table} ${s.customer} ${s.game_type}`.toLowerCase().includes(query.toLowerCase());
      const matchStatus = !statusFilter || s.status === statusFilter;
      return matchSearch && matchStatus;
    });

    container.innerHTML = `
      <div class="page-head">
        <div>
          <h2>Sessions</h2>
          <p class="page-sub">Complete record of active, paused and completed table sessions.</p>
        </div>
        <div class="page-actions">
          <button type="button" id="btn-export-sessions" class="btn btn-sm">${icon('download', 14)} Export CSV</button>
          <a href="#/live" class="btn btn-primary btn-sm">Manage Live Floor</a>
        </div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;gap:var(--space-xs);flex-wrap:wrap;margin-bottom:var(--space-md);">
        <div style="display:flex;gap:var(--space-xs);flex-wrap:wrap;flex:1;">
          <input id="sessions-search" class="input" style="max-width:300px;" placeholder="Filter by table or player…" value="${escapeHtml(query)}" />
          <select id="sessions-status" class="select" style="width:auto;">
            <option value="">All statuses</option>
            <option value="active" ${statusFilter === 'active' ? 'selected' : ''}>Active</option>
            <option value="paused" ${statusFilter === 'paused' ? 'selected' : ''}>Paused</option>
            <option value="completed" ${statusFilter === 'completed' ? 'selected' : ''}>Completed</option>
          </select>
        </div>
        <span class="badge">${filtered.length} sessions</span>
      </div>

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
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.map((s) => `
              <tr>
                <td><strong>${escapeHtml(s.table)}</strong></td>
                <td>${escapeHtml(s.customer)}</td>
                <td>${escapeHtml(s.game_type)}</td>
                <td class="mono" style="font-size:var(--text-xs);">${escapeHtml(formatDateTime(s.started_at))}</td>
                <td class="mono">${s.duration_min} min</td>
                <td class="mono"><strong>${formatMoney(s.amount)}</strong></td>
                <td><span class="badge ${s.status === 'active' ? 'badge-ok' : s.status === 'paused' ? 'badge-warn' : ''}">${escapeHtml(s.status)}</span></td>
                <td><button type="button" class="btn btn-sm session-details" data-id="${escapeHtml(s.id)}">Details</button></td>
              </tr>
            `).join('') || `<tr><td colspan="8" style="text-align:center;color:var(--color-muted);">No sessions found.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;

    container.querySelector('#sessions-search').addEventListener('input', (e) => {
      query = e.target.value;
      draw();
      const input = container.querySelector('#sessions-search');
      if (input) {
        input.focus();
        input.setSelectionRange(query.length, query.length);
      }
    });
    container.querySelector('#sessions-status').addEventListener('change', (e) => {
      statusFilter = e.target.value;
      draw();
    });
    container.querySelector('#btn-export-sessions').addEventListener('click', () => {
      exportCsv('bs-academy-sessions.csv', filtered);
    });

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
                <button type="button" class="btn btn-sm" id="session-details-close" aria-label="Close">${icon('close', 14)}</button>
              </div>
              <div class="receipt-box">
                <div class="receipt-row"><span>Started</span><span class="mono">${escapeHtml(formatDateTime(session.started_at))}</span></div>
                <div class="receipt-row"><span>Ended</span><span class="mono">${escapeHtml(formatDateTime(session.ended_at))}</span></div>
                <div class="receipt-row"><span>Duration</span><span class="mono">${Number(session.duration_min)} minutes</span></div>
                <div class="receipt-row"><span>Pricing</span><span>${Number(session.slot_minutes) > 0
                  ? `${Number(session.slot_minutes)} minute prepaid slot`
                  : `${formatMoney(session.pricing_rate)} per minute`}</span></div>
                <div class="receipt-row"><strong>Final Charge</strong><strong class="mono">${formatMoney(session.amount)}</strong></div>
              </div>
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
  };

  draw();
}
