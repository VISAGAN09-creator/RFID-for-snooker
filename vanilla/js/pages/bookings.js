import { apiGet, apiPost, DEMO_STATE } from '../data.js';
import { icon } from '../icons.js';
import { escapeHtml, formatMoney, showToast } from '../utils.js';

function defaultBookingDateTime() {
  const date = new Date();
  date.setMinutes(date.getMinutes() + 30);
  date.setMinutes(Math.ceil(date.getMinutes() / 15) * 15, 0, 0);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function localDateInputValue(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function openBookingModal(onSaved) {
  const root = document.getElementById('modal-root');
  if (!root) return;

  root.innerHTML = `
    <div class="modal-backdrop" id="bk-backdrop">
      <div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="bk-title">
        <div class="modal-header">
          <h3 id="bk-title">Reserve a Table</h3>
          <button type="button" class="btn btn-sm" id="bk-close" aria-label="Close">${icon('close', 14)}</button>
        </div>
        <div class="field">
          <label for="bk-table">Table</label>
          <select id="bk-table" class="select">
            ${DEMO_STATE.tables.map((t) => `<option value="${escapeHtml(t.name)}">${escapeHtml(t.name)} (${escapeHtml(t.type)})</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="bk-starts-at">Date & Start Time</label>
          <input id="bk-starts-at" type="datetime-local" class="input" value="${defaultBookingDateTime()}" required />
        </div>
        <div class="field">
          <label for="bk-cust-search">Customer</label>
          <div class="bk-combo" id="bk-combo" style="position:relative;">
            <input type="hidden" id="bk-cust" value="" />
            <input
              type="text"
              id="bk-cust-search"
              class="input"
              placeholder="Search by name, phone, or card ID…"
              autocomplete="off"
            />
            <div
              id="bk-cust-list"
              style="display:none;position:absolute;left:0;right:0;top:100%;margin-top:var(--space-2xs);max-height:220px;overflow-y:auto;background:var(--color-surface);border:var(--rule-hair) solid var(--color-rule-2);border-radius:var(--radius-pill);z-index:var(--z-dropdown);"
            ></div>
          </div>
        </div>
        <div class="field">
          <label for="bk-mode">Game Type</label>
          <select id="bk-mode" class="select">
            <option value="slot">Slot Game (Prepaid ₹300/hr)</option>
            <option value="losers">Loser's Game (Pay at Counter after game)</option>
          </select>
        </div>
        <div class="field" id="bk-slot-wrap">
          <label for="bk-duration">Slot Duration</label>
          <select id="bk-duration" class="select">
            <option value="30">30 Minutes (₹150 Prepaid)</option>
            <option value="60" selected>60 Minutes (₹300 Prepaid)</option>
            <option value="90">90 Minutes (₹450 Prepaid)</option>
          </select>
        </div>
        <button type="button" id="bk-submit" class="btn btn-primary btn-block">Confirm Reservation</button>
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
      custListEl.innerHTML = `<div style="padding:var(--space-xs) var(--space-sm);color:var(--color-muted);font-size:var(--text-sm);">No matching customers</div>`;
    } else {
      custListEl.innerHTML = currentMatches
        .map(
          (c, i) => `
          <div
            class="bk-cust-opt"
            data-idx="${i}"
            style="padding:var(--space-xs) var(--space-sm);cursor:pointer;display:flex;justify-content:space-between;align-items:center;font-size:var(--text-sm);border-bottom:var(--rule-hair) solid var(--color-rule);background:${i === activeIdx ? 'var(--color-paper-3)' : 'transparent'};"
          >
            <div>
              <strong>${escapeHtml(c.name)}</strong>
              <span style="color:var(--color-muted);margin-left:var(--space-xs);font-size:var(--text-xs);">${escapeHtml(c.phone || '')} · ${escapeHtml(c.card_uid || c.id)}</span>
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

    const startsAt = document.getElementById('bk-starts-at').value;
    if (!startsAt) return showToast('Choose a reservation date and start time.', true);
    const startDate = new Date(startsAt);
    const timeLabel = `${startDate.toLocaleDateString()} ${startDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    try {
      await apiPost('bookings.php', {
        table,
        customer: cust.name,
        customer_id: cust.id,
        time: timeLabel,
        starts_at: startsAt,
        duration_minutes: mode === 'slot' ? duration : 60,
        mode,
      });
      close();
      showToast(`Reserved ${table} for ${cust.name}`);
      onSaved();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Booking failed', true);
    }
  });
}

export async function renderBookings(container, range = 'all', selectedDate = localDateInputValue()) {
  selectedDate = selectedDate || localDateInputValue();
  const [bookings, tables, customers] = await Promise.all([
    apiGet('bookings.php'),
    apiGet('tables.php'),
    apiGet('customers.php'),
  ]);
  DEMO_STATE.tables = tables;
  DEMO_STATE.customers = customers;

  const rangeStart = new Date(`${selectedDate}T00:00:00`);
  if (range === 'week') {
    rangeStart.setDate(rangeStart.getDate() - ((rangeStart.getDay() + 6) % 7));
  }
  const rangeEnd = new Date(rangeStart);
  if (range === 'day') rangeEnd.setDate(rangeEnd.getDate() + 1);
  if (range === 'week') rangeEnd.setDate(rangeEnd.getDate() + 7);
  const visibleBookings = bookings.filter((booking) => {
    if (range === 'all') return true;
    if (!booking.starts_at) return false;
    const startsAt = new Date(booking.starts_at.replace(' ', 'T'));
    return startsAt >= rangeStart && startsAt < rangeEnd;
  });

  container.innerHTML = `
    <div class="page-head">
      <div>
        <h2>Table Reservations</h2>
        <p class="page-sub">Manage day and week table bookings with overlap checks and prepaid slots.</p>
      </div>
      <div class="page-actions">
        <select id="booking-range" class="select" style="width:auto;" aria-label="Booking view range">
          <option value="all" ${range === 'all' ? 'selected' : ''}>All bookings</option>
          <option value="day" ${range === 'day' ? 'selected' : ''}>Day view</option>
          <option value="week" ${range === 'week' ? 'selected' : ''}>Week view</option>
        </select>
        <input id="booking-date" class="input" style="width:auto;" type="date" value="${escapeHtml(selectedDate)}" aria-label="Booking date" />
        <button type="button" id="btn-add-booking" class="btn btn-primary btn-sm">${icon('plus', 14)} New Booking</button>
      </div>
    </div>

    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>Date / Time</th>
            <th>Table</th>
            <th>Customer</th>
            <th>Mode / Slot</th>
            <th>Status</th>
            <th>Update</th>
          </tr>
        </thead>
        <tbody>
          ${visibleBookings.map((b) => `
            <tr>
              <td class="mono" style="font-size:var(--text-xs);">${escapeHtml(b.starts_at ? new Date(b.starts_at.replace(' ', 'T')).toLocaleString() : b.time)}</td>
              <td><strong>${escapeHtml(b.table)}</strong></td>
              <td>${escapeHtml(b.customer)}</td>
              <td class="mono" style="font-size:var(--text-xs);">${escapeHtml(b.time)}</td>
              <td><span class="badge ${b.status === 'confirmed' || b.status === 'seated' ? 'badge-ok' : 'badge-bad'}">${escapeHtml(b.status.replace('_', ' '))}</span></td>
              <td><select class="select booking-status" data-id="${escapeHtml(b.id)}" style="width:auto;">
                ${['confirmed', 'seated', 'cancelled', 'no_show'].map((status) => `<option value="${status}" ${status === b.status ? 'selected' : ''}>${status.replace('_', ' ')}</option>`).join('')}
              </select></td>
            </tr>
          `).join('') || `<tr><td colspan="6" style="text-align:center;color:var(--color-muted);">No bookings in this view.</td></tr>`}
        </tbody>
      </table>
    </div>
  `;

  container.querySelector('#btn-add-booking').addEventListener('click', () => {
    openBookingModal(() => { void renderBookings(container, range, selectedDate); });
  });
  const refreshRange = () => void renderBookings(
    container,
    container.querySelector('#booking-range').value,
    container.querySelector('#booking-date').value
  );
  container.querySelector('#booking-range').addEventListener('change', refreshRange);
  container.querySelector('#booking-date').addEventListener('change', refreshRange);
  container.querySelectorAll('.booking-status').forEach((select) => {
    select.addEventListener('change', async () => {
      try {
        await apiPost('bookings.php', { action: 'status', id: select.dataset.id, status: select.value });
        showToast('Booking status updated');
        void renderBookings(container, range, selectedDate);
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Could not update booking', true);
        void renderBookings(container, range, selectedDate);
      }
    });
  });
}
