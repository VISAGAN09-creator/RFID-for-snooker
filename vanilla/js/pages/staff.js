import { apiGet, DEMO_STATE } from '../data.js';
import { escapeHtml } from '../utils.js';

export async function renderStaff(container) {
  const staff = await apiGet('admin.php?type=staff', DEMO_STATE.staff);
  container.innerHTML = `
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
              <td><span class="badge badge-ok">${escapeHtml(s.status.toUpperCase())}</span></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}
