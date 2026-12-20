import { apiGet, DEMO_STATE } from '../data.js';
import { escapeHtml, formatDateTime } from '../utils.js';

export async function renderAudit(container) {
  const audit = await apiGet('admin.php?type=audit', DEMO_STATE.audit);
  container.innerHTML = `
    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr><th>Time</th><th>Actor</th><th>Action</th><th>Detail</th></tr>
        </thead>
        <tbody>
          ${audit.map((a) => `
            <tr>
              <td class="mono" style="font-size:12px;">${escapeHtml(formatDateTime(a.time))}</td>
              <td><strong>${escapeHtml(a.actor)}</strong></td>
              <td>${escapeHtml(a.action)}</td>
              <td style="color:var(--color-muted);">${escapeHtml(a.detail)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}
