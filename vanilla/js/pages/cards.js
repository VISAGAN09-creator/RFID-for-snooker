import { apiGet, apiPost, DEMO_STATE } from '../data.js';
import { escapeHtml, formatMoney, showToast } from '../utils.js';

export async function renderCards(container) {
  const [cards, customers] = await Promise.all([
    apiGet('cards.php'),
    apiGet('customers.php'),
  ]);
  DEMO_STATE.cards = cards;
  DEMO_STATE.customers = customers;
  container.innerHTML = `
    <div class="card" style="display:flex;align-items:end;gap:12px;flex-wrap:wrap;margin-bottom:16px;">
      <div class="field" style="min-width:180px;margin:0;">
        <label>New RFID UID</label>
        <input id="new-card-uid" class="input mono" maxlength="40" placeholder="Scan or enter UID" />
      </div>
      <div class="field" style="min-width:230px;margin:0;">
        <label>Link customer (optional)</label>
        <select id="new-card-customer" class="select">
          <option value="">Unassigned</option>
          ${customers.filter((c) => !c.card_uid).map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('')}
        </select>
      </div>
      <button id="btn-issue-card" class="btn btn-primary btn-sm">Issue Card</button>
    </div>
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
                ${c.status === 'active' && c.customer !== 'Unassigned' ? `<button class="btn btn-sm replace-card" data-uid="${escapeHtml(c.uid)}">Replace</button>` : ''}
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  container.querySelector('#btn-issue-card').addEventListener('click', async () => {
    const uid = container.querySelector('#new-card-uid').value.trim().toUpperCase();
    const customerId = container.querySelector('#new-card-customer').value;
    if (!uid) return showToast('Enter or scan the new card UID.', true);
    try {
      await apiPost('cards.php', { action: 'issue', uid, customer_id: customerId });
      showToast(`Issued RFID card ${uid}`);
      renderCards(container);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not issue card', true);
    }
  });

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

  container.querySelectorAll('.replace-card').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const newUid = prompt(`Enter the new UID to replace ${btn.dataset.uid}:`);
      if (!newUid) return;
      try {
        await apiPost('cards.php', {
          action: 'replace',
          old_uid: btn.dataset.uid,
          new_uid: newUid.trim().toUpperCase(),
        });
        showToast(`Card replaced with ${newUid.trim().toUpperCase()}`);
        renderCards(container);
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Could not replace card', true);
      }
    });
  });
}
