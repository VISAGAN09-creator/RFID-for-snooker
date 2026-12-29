import { apiGet, apiPost, DEMO_STATE } from '../data.js';
import { escapeHtml, formatMoney, showToast } from '../utils.js';

export async function renderCounter(container) {
  const customers = await apiGet('customers.php');
  let selectedCustomer = customers[0] || null;
  let searchQuery = '';

  const render = () => {
    const matches = searchQuery.trim()
      ? customers.filter((c) =>
          (c.phone || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
          (c.card_uid || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
          (c.name || '').toLowerCase().includes(searchQuery.toLowerCase())
        )
      : customers.slice(0, 4);

    container.innerHTML = `
      <div class="grid-2">
        <div class="card">
          <h3 style="margin-bottom:12px;">Quick Wallet Recharge</h3>
          <div class="field">
            <label>Search by Phone No., RFID UID, or Name</label>
            <input id="recharge-search" type="text" class="input" placeholder="e.g. 98765 or RFID-1001" value="${escapeHtml(searchQuery)}" />
          </div>

          <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:14px;max-height:160px;overflow-y:auto;">
            ${matches.length ? matches.map((c) => {
              const isSel = selectedCustomer && selectedCustomer.id === c.id;
              return `
                <button type="button" class="btn select-cust-btn" data-id="${c.id}" style="justify-content:space-between;${isSel ? 'border-color:var(--color-accent);background:var(--color-accent-soft);' : ''}">
                  <span><strong>${escapeHtml(c.name)}</strong> <span class="mono" style="font-size:11px;color:var(--color-muted);">(${escapeHtml(c.card_uid)} · ${escapeHtml(c.phone)})</span></span>
                  <span class="mono" style="font-weight:700;">${formatMoney(c.balance)}</span>
                </button>
              `;
            }).join('') : `<div style="font-size:12px;color:var(--color-muted);padding:8px 0;">No matching customer found.</div>`}
          </div>

          <div class="field">
            <label>Amount (₹)</label>
            <input id="recharge-amount" type="number" class="input mono" value="500" min="200" step="50" />
            <div style="display:flex;gap:8px;margin-top:6px;">
              ${[200, 500, 1000, 2000].map((amt) => `<button type="button" class="btn btn-sm quick-amt" data-amt="${amt}">₹${amt}</button>`).join('')}
            </div>
          </div>
          <div class="field">
            <label>Payment Method</label>
            <select id="recharge-method" class="select">
              <option value="UPI">UPI</option>
              <option value="Cash">Cash</option>
            </select>
          </div>
          <button id="btn-recharge" class="btn btn-primary" ${!selectedCustomer ? 'disabled' : ''}>
            Add Balance ${selectedCustomer ? `to ${escapeHtml(selectedCustomer.name)}` : ''}
          </button>
        </div>

        <div class="card">
          <h3 style="margin-bottom:12px;">New Customer & Issue RFID Card</h3>
          <div class="field">
            <label>Full Name</label>
            <input id="new-cust-name" type="text" class="input" placeholder="e.g. Rahul Sharma" />
          </div>
          <div class="field">
            <label>Phone Number</label>
            <input id="new-cust-phone" type="text" class="input" placeholder="+91 98..." />
          </div>
          <div class="field">
            <label>RFID Card UID</label>
            <input id="new-cust-uid" type="text" class="input mono" placeholder="RFID-1006" />
          </div>
          <div class="field">
            <label>Initial Top-up (₹)</label>
            <input id="new-cust-bal" type="number" class="input mono" value="500" />
          </div>
          <button id="btn-issue-card" class="btn btn-dark">Create & Issue Card</button>
        </div>
        <div class="card">
          <h3 style="margin-bottom:12px;">Winner Stays (Loser's Game) Settlement</h3>
          <p style="font-size:12px;color:var(--color-muted);margin-bottom:12px;">
            Settle at the counter after the game: enter wins & losses to debit the loser's wallet.
          </p>
          <div class="grid-2">
            <div class="field">
              <label>Wins</label>
              <input id="ws-wins" type="number" class="input mono" value="0" min="0" />
            </div>
            <div class="field">
              <label>Losses (Charged)</label>
              <input id="ws-losses" type="number" class="input mono" value="1" min="1" />
            </div>
          </div>
          <div class="field">
            <label>Rate per Frame (₹)</label>
            <input id="ws-rate" type="number" class="input mono" value="60" min="10" />
          </div>
          <button id="btn-ws-settle" class="btn btn-danger" ${!selectedCustomer ? 'disabled' : ''}>
            Settle & Debit ${selectedCustomer ? escapeHtml(selectedCustomer.name) : ''}
          </button>
        </div>
      </div>
    `;

    const searchInput = container.querySelector('#recharge-search');
    searchInput.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      render();
      const el = container.querySelector('#recharge-search');
      el.focus();
      el.setSelectionRange(searchQuery.length, searchQuery.length);
    });

    container.querySelectorAll('.select-cust-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedCustomer = customers.find((c) => c.id === btn.dataset.id) || null;
        render();
      });
    });

    container.querySelectorAll('.quick-amt').forEach((b) => {
      b.addEventListener('click', () => {
        container.querySelector('#recharge-amount').value = b.dataset.amt;
      });
    });

    container.querySelector('#btn-recharge').addEventListener('click', async (event) => {
      if (!selectedCustomer) return showToast('Select a customer first', true);
      const amount = Number(container.querySelector('#recharge-amount').value || 0);
      const method = container.querySelector('#recharge-method').value;
      if (amount < 200) return showToast('Minimum top-up is ₹200', true);
      const button = event.currentTarget;
      button.disabled = true;
      try {
        await apiPost('topup.php', { customer_id: selectedCustomer.id, amount, method });
        showToast(`Added ${formatMoney(amount)} (${method}) to ${selectedCustomer.name}`);
        await renderCounter(container);
      } catch (e) {
        button.disabled = false;
        showToast(e instanceof Error ? e.message : 'Top-up failed', true);
      }
    });

    container.querySelector('#btn-issue-card').addEventListener('click', async (event) => {
      const name = container.querySelector('#new-cust-name').value.trim();
      const phone = container.querySelector('#new-cust-phone').value.trim();
      const card_uid = container.querySelector('#new-cust-uid').value.trim().toUpperCase();
      const balance = Number(container.querySelector('#new-cust-bal').value || 0);
      if (!name || !card_uid) return showToast('Name and Card UID are required', true);
      const button = event.currentTarget;
      button.disabled = true;
      try {
        await apiPost('customers.php', { name, phone, card_uid, balance });
        showToast(`Issued ${card_uid} to ${name}`);
        await renderCounter(container);
      } catch (e) {
        button.disabled = false;
        showToast(e instanceof Error ? e.message : 'Could not issue card', true);
      }
    });
    container.querySelector('#btn-ws-settle').addEventListener('click', async (event) => {
      if (!selectedCustomer) return showToast('Select a customer first', true);
      const wins = Number(container.querySelector('#ws-wins').value || 0);
      const losses = Number(container.querySelector('#ws-losses').value || 0);
      const rate = Number(container.querySelector('#ws-rate').value || 60);
      const totalDebit = losses * rate;
      if (losses <= 0 || totalDebit <= 0) return showToast('Enter at least 1 loss to debit', true);
      if (Number(selectedCustomer.balance) < totalDebit) {
        return showToast(`Insufficient balance (${formatMoney(selectedCustomer.balance)}). Need ${formatMoney(totalDebit)}.`, true);
      }
      const button = event.currentTarget;
      button.disabled = true;
      try {
        await apiPost('winner_stays.php', {
          action: 'settle',
          customer_id: selectedCustomer.id,
          amount: totalDebit,
          reason: `Winner Stays Settlement (${wins}W / ${losses}L @ ₹${rate})`,
        });
        showToast(`Debited ${formatMoney(totalDebit)} from ${selectedCustomer.name} (${wins}W / ${losses}L)`);
        await renderCounter(container);
      } catch (error) {
        button.disabled = false;
        showToast(error instanceof Error ? error.message : 'Settlement failed', true);
      }
    });
  };

  render();
}
