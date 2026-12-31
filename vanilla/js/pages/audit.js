import { apiGet } from '../data.js';
import { escapeHtml, formatDateTime } from '../utils.js';

export async function renderAudit(container) {
  const audit = await apiGet('admin.php?type=audit');
  container.innerHTML = `
    <div class="page-head">
      <div>
        <h2>Audit Log</h2>
        <p class="page-sub">System-recorded trail of logins, wallet operations, card replacements and table changes.</p>
      </div>
      <div class="page-actions">
        <span class="badge">${audit.length} recent entries</span>
      </div>
    </div>

    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr><th>Time</th><th>Actor</th><th>Action</th><th>Detail</th></tr>
        </thead>
        <tbody>
          ${audit.map((a) => `
            <tr>
              <td class="mono" style="font-size:var(--text-xs);">${escapeHtml(formatDateTime(a.time))}</td>
              <td><strong>${escapeHtml(a.actor)}</strong></td>
              <td>${escapeHtml(a.action)}</td>
              <td style="color:var(--color-muted);">${escapeHtml(a.detail)}</td>
            </tr>
          `).join('') || `<tr><td colspan="4" style="text-align:center;color:var(--color-muted);">No audit entries yet.</td></tr>`}
        </tbody>
      </table>
    </div>
  `;
}
