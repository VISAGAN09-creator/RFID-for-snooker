import { apiGet, apiPost, DEMO_STATE } from '../data.js';
import { escapeHtml, formatMoney, showToast } from '../utils.js';

export async function renderCanteen(container) {
  const [products, customers] = await Promise.all([
    apiGet('canteen.php'),
    apiGet('customers.php'),
  ]);
  DEMO_STATE.customers = customers;
  container.innerHTML = `
    <div class="card" style="display:flex;gap:12px;align-items:end;flex-wrap:wrap;margin-bottom:16px;">
      <div class="field" style="min-width:170px;margin:0;">
        <label>Payment method</label>
        <select id="canteen-method" class="select">
          <option value="Cash">Cash</option><option value="UPI">UPI</option><option value="Wallet">Wallet</option>
        </select>
      </div>
      <div class="field" style="min-width:240px;margin:0;">
        <label>Customer / active session (optional)</label>
        <select id="canteen-customer" class="select">
          <option value="">Select customer</option>
          ${customers.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)} · ${formatMoney(c.balance)}</option>`).join('')}
        </select>
      </div>
    </div>
    <div class="grid-4">
      ${products.map((p) => `
        <div class="card">
          <div class="badge" style="margin-bottom:8px;">${escapeHtml(p.category)}</div>
          <h3 style="font-size:16px;margin-bottom:4px;">${escapeHtml(p.name)}</h3>
          <div class="mono" style="font-size:20px;font-weight:700;margin-bottom:8px;">${formatMoney(p.price)}</div>
          <div style="font-size:12px;color:var(--color-muted);margin-bottom:12px;">Stock: ${p.stock}</div>
          <div style="display:flex;gap:8px;">
            <input class="input mono sell-qty" aria-label="Quantity" type="number" min="1" max="${Math.max(1, Number(p.stock))}" value="1" style="width:76px;" ${Number(p.stock) < 1 ? 'disabled' : ''} />
            <button class="btn btn-primary btn-sm sell-item" data-id="${escapeHtml(p.id)}" ${Number(p.stock) < 1 ? 'disabled' : ''}>Sell</button>
          </div>
        </div>
      `).join('')}
    </div>
  `;

  container.querySelectorAll('.sell-item').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const method = container.querySelector('#canteen-method').value;
      const customerId = container.querySelector('#canteen-customer').value;
      if (method === 'Wallet' && !customerId) {
        return showToast('Select the customer whose wallet should be charged.', true);
      }
      try {
        const quantity = Number(btn.parentElement.querySelector('.sell-qty').value);
        const result = await apiPost('canteen.php', {
          id: btn.dataset.id,
          quantity,
          method,
          customer_id: customerId,
        });
        showToast(`Sale recorded · ${formatMoney(result.total)}`);
        renderCanteen(container);
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Sale failed', true);
      }
    });
  });
}
