import { apiGet, apiPost, DEMO_STATE } from '../data.js';
import { escapeHtml, formatMoney, showToast } from '../utils.js';

export async function renderCards(container) {
  const cards = await apiGet('cards.php', DEMO_STATE.cards);
  container.innerHTML = `
    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>Card UID</th>
            <th>Customer</th>
            <th>Status</th>
            <th>Balance</th>
            <th>Issued</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${cards.map((c) => `
            <tr>
              <td class="mono"><strong>${escapeHtml(c.uid)}</strong></td>
              <td>${escapeHtml(c.customer)}</td>
              <td><span class="badge ${c.status === 'active' ? 'badge-ok' : 'badge-bad'}">${escapeHtml(c.status.toUpperCase())}</span></td>
              <td class="mono">${formatMoney(c.balance)}</td>
              <td class="mono">${escapeHtml(c.issued_at)}</td>
              <td>
                <button class="btn btn-sm toggle-card" data-uid="${escapeHtml(c.uid)}" data-status="${c.status}">
                  ${c.status === 'active' ? 'Block' : 'Unblock'}
                </button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  container.querySelectorAll('.toggle-card').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const next = btn.dataset.status === 'active' ? 'blocked' : 'active';
      try {
        await apiPost('cards.php', { uid: btn.dataset.uid, status: next });
        showToast(`Card ${btn.dataset.uid} is now ${next}`);
        renderCards(container);
      } catch (e) {
        showToast(e.message, true);
      }
    });
  });
}
