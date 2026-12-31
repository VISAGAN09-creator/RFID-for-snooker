import { apiGet } from '../data.js';
import { escapeHtml } from '../utils.js';

export async function renderStaff(container) {
  const staff = await apiGet('admin.php?type=staff');
  container.innerHTML = `
    <div class="page-head">
      <div>
        <h2>Staff & Roles</h2>
        <p class="page-sub">Active counter operators and club owners authorized to sign in.</p>
      </div>
      <div class="page-actions">
        <span class="badge">${staff.length} staff profiles</span>
      </div>
    </div>

    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr><th>Name</th><th>Role</th><th>Status</th></tr>
        </thead>
        <tbody>
          ${staff.map((s) => `
            <tr>
              <td><strong>${escapeHtml(s.name)}</strong></td>
              <td>${escapeHtml(s.role)}</td>
              <td><span class="badge ${s.status === 'active' ? 'badge-ok' : 'badge-bad'}">${escapeHtml(s.status)}</span></td>
            </tr>
          `).join('') || `<tr><td colspan="3" style="text-align:center;color:var(--color-muted);">No staff members configured.</td></tr>`}
        </tbody>
      </table>
    </div>
  `;
}
