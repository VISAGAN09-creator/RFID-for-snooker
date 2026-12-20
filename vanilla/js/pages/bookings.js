import { apiGet, apiPost, DEMO_STATE } from '../data.js';
import { escapeHtml, formatMoney, showToast } from '../utils.js';

function openBookingModal(onSaved) {
  const root = document.getElementById('modal-root');
  if (!root) return;

  root.innerHTML = `
    <div class="modal-backdrop" id="bk-backdrop">
      <div class="modal-box">
        <div class="modal-header">
          <h3>Reserve a Table</h3>
          <button class="btn btn-sm" id="bk-close">✕</button>
        </div>
        <div class="field">
          <label>Table</label>
          <select id="bk-table" class="select">
            ${DEMO_STATE.tables.map((t) => `<option value="${escapeHtml(t.name)}">${escapeHtml(t.name)} (${escapeHtml(t.type)})</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label>Customer</label>
          <div class="bk-combo" id="bk-combo" style="position:relative;">
            <input type="hidden" id="bk-cust" value="" />
            <input
              type="text"
              id="bk-cust-search"
              class="input"
              placeholder="Search by name, phone, or card ID..."
              autocomplete="off"
              style="width:100%;"
            />
            <div
              id="bk-cust-list"
              style="display:none;position:absolute;left:0;right:0;top:100%;margin-top:4px;max-height:220px;overflow-y:auto;background:var(--surface,#fff);border:1px solid var(--border,#e2e8f0);border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,0.12);z-index:50;"
            ></div>
          </div>
        </div>
        <div class="field">
          <label>Game Type</label>
          <select id="bk-mode" class="select">
            <option value="slot">Slot Game (Prepaid ₹300/hr)</option>
            <option value="losers">Loser's Game (Pay at Counter after game)</option>
          </select>
        </div>
        <div class="field" id="bk-slot-wrap">
          <label>Slot Duration</label>
          <select id="bk-duration" class="select">
            <option value="30">30 Minutes (₹150 Prepaid)</option>
            <option value="60" selected>60 Minutes (₹300 Prepaid)</option>
            <option value="90">90 Minutes (₹450 Prepaid)</option>
          </select>
        </div>
        <button id="bk-submit" class="btn btn-primary">Confirm Reservation</button>
      </div>
    </div>
  `;

  const close = () => { root.innerHTML = ''; };
  document.getElementById('bk-close').addEventListener('click', close);
  document.getElementById('bk-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'bk-backdrop') close();
  });

  const custIdEl = document.getElementById('bk-cust');
  const custSearchEl = document.getElementById('bk-cust-search');
  const custListEl = document.getElementById('bk-cust-list');
  let activeIdx = -1;
  let currentMatches = [];

  const renderCustomerList = (query) => {
    const q = query.trim().toLowerCase();
    currentMatches = DEMO_STATE.customers
      .filter((c) => {
        if (!q) return true;
        return (
          (c.name && c.name.toLowerCase().includes(q)) ||
          (c.phone && c.phone.toLowerCase().includes(q)) ||
          (c.card_uid && c.card_uid.toLowerCase().includes(q)) ||
          (c.id && c.id.toLowerCase().includes(q))
        );
      })
      .slice(0, 20);

    activeIdx = currentMatches.length > 0 ? 0 : -1;

    if (currentMatches.length === 0) {
      custListEl.innerHTML = `<div style="padding:10px 12px;color:var(--muted,#64748b);font-size:13px;">No matching customers</div>`;
    } else {
      custListEl.innerHTML = currentMatches
        .map(
          (c, i) => `
          <div
            class="bk-cust-opt"
            data-idx="${i}"
            style="padding:8px 12px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;font-size:13px;border-bottom:1px solid var(--border,#f1f5f9);background:${i === activeIdx ? 'var(--bg-soft,#f1f5f9)' : 'transparent'};"
          >
            <div>
              <strong>${escapeHtml(c.name)}</strong>
              <span style="color:var(--muted,#64748b);margin-left:6px;font-size:12px;">${escapeHtml(c.phone || '')} · ${escapeHtml(c.card_uid || c.id)}</span>
            </div>
            <span class="mono" style="font-weight:600;">${formatMoney(c.balance)}</span>
          </div>`
        )
        .join('');
    }
    custListEl.style.display = 'block';
  };

  const selectCustomer = (c) => {
    custIdEl.value = c.id;
    custSearchEl.value = `${c.name} (${formatMoney(c.balance)})`;
    custListEl.style.display = 'none';
  };

  custSearchEl.addEventListener('focus', () => renderCustomerList(custSearchEl.value));
  custSearchEl.addEventListener('input', () => {
    custIdEl.value = '';
    renderCustomerList(custSearchEl.value);
  });

  custSearchEl.addEventListener('keydown', (e) => {
    if (custListEl.style.display === 'none') return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (currentMatches.length > 0) {
        activeIdx = (activeIdx + 1) % currentMatches.length;
        renderCustomerList(custSearchEl.value);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (currentMatches.length > 0) {
        activeIdx = (activeIdx - 1 + currentMatches.length) % currentMatches.length;
        renderCustomerList(custSearchEl.value);
      }
    } else if (e.key === 'Enter') {
      if (activeIdx >= 0 && currentMatches[activeIdx]) {
        e.preventDefault();
        selectCustomer(currentMatches[activeIdx]);
      }
    } else if (e.key === 'Escape') {
      custListEl.style.display = 'none';
    }
  });

  custListEl.addEventListener('mousedown', (e) => {
    const opt = e.target.closest('.bk-cust-opt');
    if (!opt) return;
    const idx = Number(opt.dataset.idx);
    if (currentMatches[idx]) selectCustomer(currentMatches[idx]);
  });

  document.addEventListener(
    'click',
    (e) => {
      if (!e.target.closest('#bk-combo')) {
        custListEl.style.display = 'none';
      }
    },
    { capture: true }
  );

  const modeEl = document.getElementById('bk-mode');
  const slotWrap = document.getElementById('bk-slot-wrap');
  modeEl.addEventListener('change', () => {
    slotWrap.style.display = modeEl.value === 'slot' ? 'flex' : 'none';
  });

  document.getElementById('bk-submit').addEventListener('click', async () => {
    const table = document.getElementById('bk-table').value;
    const custId = document.getElementById('bk-cust').value;
    const mode = modeEl.value;
    const duration = Number(document.getElementById('bk-duration').value || 60);
    const cust = DEMO_STATE.customers.find((c) => c.id === custId);
    if (!cust) return showToast('Please select a customer from the list.', true);

    if (mode === 'slot') {
      const fee = Math.round((duration / 60) * 300);
      if (Number(cust.balance) < fee) {
        return showToast(`Insufficient balance (${formatMoney(cust.balance)}). Need ${formatMoney(fee)}.`, true);
      }
      cust.balance -= fee;
      DEMO_STATE.ledger.unshift({
        id: 'l' + Date.now(),
        time: new Date().toISOString(),
        customer: cust.name,
        type: 'slot',
        method: 'Wallet',
        amount: -fee,
        balance_after: cust.balance,
        note: `Prepaid Booking: ${table} (${duration}m)`,
      });
    }

    await apiPost('bookings.php', {
      table,
      customer: cust.name,
      time: mode === 'slot' ? `${duration}m Slot (Prepaid)` : "Loser's Game",
    });
    close();
    showToast(`Reserved ${table} for ${cust.name}`);
    onSaved();
  });
}

export async function renderBookings(container) {
  const bookings = await apiGet('bookings.php', DEMO_STATE.bookings);
  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
      <h3>Table Reservations</h3>
      <button id="btn-add-booking" class="btn btn-primary btn-sm">+ New Booking</button>
    </div>
    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>Table</th>
            <th>Customer</th>
            <th>Mode / Slot</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${bookings.map((b) => `
            <tr>
              <td><strong>${escapeHtml(b.table)}</strong></td>
              <td>${escapeHtml(b.customer)}</td>
              <td class="mono">${escapeHtml(b.time)}</td>
              <td><span class="badge badge-ok">${escapeHtml(b.status.toUpperCase())}</span></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  container.querySelector('#btn-add-booking').addEventListener('click', () => {
    openBookingModal(() => renderBookings(container));
  });
}
