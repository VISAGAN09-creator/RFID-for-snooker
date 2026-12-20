import { apiGet, apiPost, DEMO_STATE } from '../data.js';
import { escapeHtml, formatMoney, showToast } from '../utils.js';

export async function renderCanteen(container) {
  const products = await apiGet('canteen.php', DEMO_STATE.products);
  container.innerHTML = `
    <div class="grid-4">
      ${products.map((p) => `
        <div class="card">
          <div class="badge" style="margin-bottom:8px;">${escapeHtml(p.category)}</div>
          <h3 style="font-size:16px;margin-bottom:4px;">${escapeHtml(p.name)}</h3>
          <div class="mono" style="font-size:20px;font-weight:700;margin-bottom:8px;">${formatMoney(p.price)}</div>
          <div style="font-size:12px;color:var(--color-muted);margin-bottom:12px;">Stock: ${p.stock}</div>
          <button class="btn btn-primary btn-sm sell-item" data-id="${p.id}">Sell 1</button>
        </div>
      `).join('')}
    </div>
  `;

  container.querySelectorAll('.sell-item').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiPost('canteen.php', { id: btn.dataset.id });
        showToast('Sold 1 item');
        renderCanteen(container);
      } catch (e) {
        showToast(e.message, true);
      }
    });
  });
}
