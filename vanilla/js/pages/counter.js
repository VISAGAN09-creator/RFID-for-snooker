import { apiGet, apiPost, DEMO_STATE } from '../data.js';
import { icon } from '../icons.js';
import { openSimulateTapModal } from '../tapModal.js';
import { openTopupModal } from '../topupModal.js';
import { escapeHtml, formatDateTime, formatMoney, playSound, showToast } from '../utils.js';

let activeTapListener = null;

function getUidFromHash() {
  const queryPart = (location.hash || '').split('?')[1] || '';
  const params = new URLSearchParams(queryPart);
  return (params.get('uid') || '').trim().toUpperCase();
}

export async function renderCounter(container) {
  if (activeTapListener) {
    window.removeEventListener('snooker:rfid-tap', activeTapListener);
    activeTapListener = null;
  }

  container.innerHTML = `
    <div class="page-head">
      <div>
        <h2>Counter</h2>
        <p class="page-sub">Loading card registry and member records…</p>
      </div>
    </div>
    <div class="panel-recessed" style="display:flex;align-items:center;gap:var(--space-sm);">
      <span class="spinner" aria-hidden="true"></span>
      <span>Synchronizing RFID cards and customer profiles…</span>
    </div>
  `;

  const [customers, cards, tables, settings] = await Promise.all([
    apiGet('customers.php'),
    apiGet('cards.php'),
    apiGet('tables.php'),
    apiGet('admin.php?type=settings'),
  ]);
  DEMO_STATE.customers = customers;
  DEMO_STATE.cards = cards;
  DEMO_STATE.tables = tables;
  DEMO_STATE.settings = settings;

  const minRequiredBalance = Math.max(
    Math.round(Number(settings.per_minute_rate || 4) * Number(settings.minimum_charge_minutes || 15)),
    Math.round(Number(settings.per_minute_rate || 4) * Number(settings.low_balance_alert_minutes || 15)),
    100
  );

  const state = {
    mode: 'waiting', // 'waiting' | 'new-card' | 'existing-card' | 'issued'
    uid: '',
    card: null,
    customer: null,
    detail: null,
    detailLoading: false,
    // New customer form fields
    name: '',
    phone: '',
    balance: 300,
    submitting: false,
    error: '',
    receipt: null,
  };

  const refreshAll = async () => {
    const [nextCustomers, nextCards, nextTables] = await Promise.all([
      apiGet('customers.php'),
      apiGet('cards.php'),
      apiGet('tables.php'),
    ]);
    DEMO_STATE.customers = nextCustomers;
    DEMO_STATE.cards = nextCards;
    DEMO_STATE.tables = nextTables;
    customers.splice(0, customers.length, ...nextCustomers);
    cards.splice(0, cards.length, ...nextCards);
    tables.splice(0, tables.length, ...nextTables);
  };

  const resetToWaiting = () => {
    state.mode = 'waiting';
    state.uid = '';
    state.card = null;
    state.customer = null;
    state.detail = null;
    state.detailLoading = false;
    state.name = '';
    state.phone = '';
    state.balance = 300;
    state.submitting = false;
    state.error = '';
    state.receipt = null;
    if (location.hash.includes('?')) {
      history.replaceState(null, '', '#/counter');
    }
    draw();
  };

  const handleCardTap = async (rawUid) => {
    const uid = String(rawUid || '').trim().toUpperCase();
    if (!uid) {
      state.error = 'Tap or enter a valid RFID card UID.';
      draw();
      return;
    }

    state.error = '';
    state.uid = uid;
    state.receipt = null;
    state.detail = null;

    // Refresh cards & customers to ensure latest DB state
    try {
      await refreshAll();
    } catch {
      // Fall back to already loaded arrays if refresh fails
    }

    const card = cards.find((c) => c.uid.toUpperCase() === uid) || null;
    const customer = customers.find((m) => m.card_uid && m.card_uid.toUpperCase() === uid) || null;

    if (!card) {
      // New Card -> ask for customer details & issue card
      playSound('success');
      state.mode = 'new-card';
      state.card = null;
      state.customer = null;
      state.name = '';
      state.phone = '';
      state.balance = 300;
      draw();
      return;
    }

    // Existing Card -> show customer details & check balance
    state.mode = 'existing-card';
    state.card = card;
    state.customer = customer;

    const bal = Number(customer ? customer.balance : card.balance);
    const insufficient = card.status !== 'active' || bal < minRequiredBalance;
    playSound(insufficient ? 'error' : 'success');

    if (customer) {
      state.detailLoading = true;
      draw();
      try {
        state.detail = await apiGet(`customers.php?id=${encodeURIComponent(customer.id)}`);
      } catch {
        state.detail = null;
      } finally {
        state.detailLoading = false;
        draw();
      }
    } else {
      draw();
    }
  };

  const renderWaitingView = () => `
    <section class="panel" style="max-width:680px;">
      <div class="rfid-zone rfid-zone--listening" style="padding:var(--space-lg);">
        <div class="rfid-zone-head" style="margin-bottom:var(--space-md);">
          <div class="rfid-status-row">
            <div class="rfid-icon-box" style="width:44px;height:44px;">${icon('rfid', 22)}</div>
            <div>
              <h3 style="font-size:var(--text-xl);">Tap the card to Continue</h3>
              <p style="font-size:var(--text-sm);color:var(--color-muted);margin-top:var(--space-3xs);">
                Present a new or existing RFID card to the reader. New cards open customer registration; existing cards display member details and balance status.
              </p>
            </div>
          </div>
        </div>

        ${state.error ? `
          <div class="alert-box alert-box--error" style="margin-bottom:var(--space-md);" role="alert">
            ${icon('alert', 16)}
            <span>${escapeHtml(state.error)}</span>
          </div>
        ` : ''}

        <div style="display:flex;gap:var(--space-xs);flex-wrap:wrap;align-items:center;">
          <input id="cnt-tap-input" class="input mono" style="flex:1;min-width:220px;" placeholder="Waiting for scan… or enter Card UID (e.g. RFID-1001)" value="${escapeHtml(state.uid)}" autocomplete="off" />
          <button type="button" id="cnt-tap-go" class="btn btn-primary">Continue</button>
          <button type="button" id="cnt-sim-tap" class="btn">${icon('rfid', 14)} Simulate Tap (F9)</button>
        </div>
      </div>
    </section>
  `;

  const renderNewCardView = () => `
    <div class="steps-row" aria-label="New customer steps">
      <div class="step-item is-done"><span class="step-num">✓</span> New card detected (${escapeHtml(state.uid)})</div>
      <div class="step-item is-active"><span class="step-num">2</span> Customer details & issue card</div>
      <div class="step-item"><span class="step-num">3</span> Confirmation</div>
    </div>

    <div class="split-workbench">
      <section class="panel">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:var(--space-sm);margin-bottom:var(--space-md);flex-wrap:wrap;">
          <div>
            <h3 class="panel-title">New Customer & Issue Card</h3>
            <p class="panel-desc" style="margin-bottom:0;">Card <span class="mono"><strong>${escapeHtml(state.uid)}</strong></span> is unregistered. Enter customer details to issue this card.</p>
          </div>
          <button type="button" id="cnt-back-tap" class="btn btn-sm">${icon('arrowLeft', 14)} Tap Another Card</button>
        </div>

        ${state.error ? `
          <div class="alert-box alert-box--error" style="margin-bottom:var(--space-md);" role="alert">
            ${icon('alert', 16)}
            <span>${escapeHtml(state.error)}</span>
          </div>
        ` : ''}

        <div class="field">
          <label for="nc-uid-locked">Tapped RFID Card UID</label>
          <input id="nc-uid-locked" type="text" class="input mono" value="${escapeHtml(state.uid)}" disabled />
        </div>

        <div class="grid-2">
          <div class="field">
            <label for="nc-name">Full Name (required)</label>
            <input id="nc-name" type="text" class="input" placeholder="e.g. Rahul Sharma" value="${escapeHtml(state.name)}" maxlength="100" required />
            <div class="field-help">Letters and spaces only.</div>
          </div>
          <div class="field">
            <label for="nc-phone">Phone Number (required)</label>
            <input id="nc-phone" type="tel" inputmode="numeric" class="input mono" placeholder="e.g. 9876543210" value="${escapeHtml(state.phone)}" maxlength="10" required />
            <div class="field-help">Numbers only (up to 10 digits).</div>
          </div>
        </div>

        <div class="field" style="margin-bottom:var(--space-md);">
          <label for="nc-balance">Initial Balance (₹)</label>
          <input id="nc-balance" type="number" class="input mono" min="0" step="50" value="${escapeHtml(state.balance)}" />
          <div style="display:flex;gap:var(--space-xs);margin-top:var(--space-xs);flex-wrap:wrap;">
            ${[0, 300, 500, 1000, 2000].map((amt) => `
              <button type="button" class="btn btn-sm nc-preset ${Number(state.balance) === amt ? 'btn-dark' : ''}" data-amt="${amt}">₹${amt.toLocaleString('en-IN')}</button>
            `).join('')}
          </div>
        </div>

        <button type="button" id="nc-submit" class="btn btn-primary" ${state.submitting ? 'disabled aria-busy="true"' : ''}>
          ${state.submitting ? '<span class="spinner" aria-hidden="true"></span> Issuing Card…' : `${icon('userPlus', 15)} Create Customer & Issue Card`}
        </button>
      </section>

      <aside class="panel-recessed">
        <h3 style="margin-bottom:var(--space-sm);">Card Registration Summary</h3>
        <div class="receipt-row"><span>Card Status</span><span class="badge badge-cool">New / Available</span></div>
        <div class="receipt-row"><span>RFID UID</span><span class="mono">${escapeHtml(state.uid)}</span></div>
        <div class="receipt-row"><span>Customer Name</span><span id="nc-summary-name">${escapeHtml(state.name.trim() || '—')}</span></div>
        <div class="receipt-row"><span>Phone</span><span id="nc-summary-phone" class="mono">${escapeHtml(state.phone.trim() || '—')}</span></div>
        <div class="receipt-row"><span>Opening Balance</span><span id="nc-summary-balance" class="mono">${formatMoney(state.balance)}</span></div>
      </aside>
    </div>
  `;

  const renderIssuedView = () => `
    <section class="panel" style="max-width:620px;">
      <div class="alert-box alert-box--ok" style="margin-bottom:var(--space-md);">
        ${icon('check', 18)}
        <div>
          <strong>Customer registered and card issued</strong>
          <div style="font-size:var(--text-xs);margin-top:var(--space-3xs);">Account and RFID card are now active.</div>
        </div>
      </div>

      <div class="receipt-box" style="margin-bottom:var(--space-md);">
        <div class="receipt-row"><span>Customer Name</span><span>${escapeHtml(state.receipt.name)}</span></div>
        <div class="receipt-row"><span>Phone Number</span><span>${escapeHtml(state.receipt.phone || 'Not provided')}</span></div>
        <div class="receipt-row"><span>RFID Card UID</span><span class="mono">${escapeHtml(state.receipt.uid)}</span></div>
        <div class="receipt-row"><span>Opening Balance</span><span class="mono" style="font-size:var(--text-lg);">${formatMoney(state.receipt.balance)}</span></div>
      </div>

      <div style="display:flex;gap:var(--space-xs);flex-wrap:wrap;">
        <button type="button" id="cnt-next-card" class="btn btn-primary">${icon('rfid', 15)} Tap Next Card</button>
        <a href="#/customers" class="btn">View Customers</a>
        <a href="#/cards" class="btn">View Cards</a>
      </div>
    </section>
  `;

  const renderExistingCardView = () => {
    const card = state.card;
    const cust = state.customer;
    const bal = Number(cust ? cust.balance : card.balance);
    const isBlocked = card.status !== 'active';
    const isInsufficient = !isBlocked && bal < minRequiredBalance;
    const activeTable = tables.find(
      (t) => (t.status === 'playing' || t.status === 'winner_stays') && t.card_uid && t.card_uid.toUpperCase() === card.uid.toUpperCase()
    );

    return `
      <div class="split-workbench">
        <section class="panel">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:var(--space-sm);margin-bottom:var(--space-md);flex-wrap:wrap;">
            <div>
              <h3 class="panel-title">Existing Card Detected</h3>
              <p class="panel-desc" style="margin-bottom:0;">Card <span class="mono"><strong>${escapeHtml(card.uid)}</strong></span> is already registered.</p>
            </div>
            <button type="button" id="cnt-back-tap" class="btn btn-sm">${icon('arrowLeft', 14)} Tap Another Card</button>
          </div>

          ${isBlocked ? `
            <div class="alert-box alert-box--error" style="margin-bottom:var(--space-md);" role="alert">
              ${icon('alert', 18)}
              <div>
                <strong>Card is ${escapeHtml(card.status.toUpperCase())}</strong>
                <div style="font-size:var(--text-xs);margin-top:var(--space-3xs);">This card cannot be used until unblocked in the Cards section.</div>
              </div>
            </div>
          ` : isInsufficient ? `
            <div class="alert-box alert-box--warn" style="margin-bottom:var(--space-md);" role="alert">
              ${icon('alert', 18)}
              <div>
                <strong>Insufficient Balance Warning</strong>
                <div style="font-size:var(--text-xs);margin-top:var(--space-3xs);">
                  Available balance is ${formatMoney(bal)}, which is below the minimum recommended ${formatMoney(minRequiredBalance)}.
                </div>
              </div>
            </div>
          ` : `
            <div class="alert-box alert-box--ok" style="margin-bottom:var(--space-md);">
              ${icon('check', 18)}
              <div>
                <strong>Card Active · Sufficient Balance</strong>
                <div style="font-size:var(--text-xs);margin-top:var(--space-3xs);">Customer account is active and ready for table play.</div>
              </div>
            </div>
          `}

          ${cust ? `
            <div class="member-readout">
              <div>
                <div class="readout-label">Customer Name</div>
                <div class="readout-val">${escapeHtml(cust.name)}</div>
                <div style="font-size:var(--text-xs);color:var(--color-muted);">${escapeHtml(cust.phone || 'No phone')}</div>
              </div>
              <div>
                <div class="readout-label">Card UID</div>
                <div class="readout-val mono">${escapeHtml(card.uid)}</div>
                <span class="badge ${isBlocked ? 'badge-bad' : 'badge-ok'}">${escapeHtml(card.status)}</span>
              </div>
              <div>
                <div class="readout-label">Tier & Visits</div>
                <div class="readout-val">${escapeHtml(cust.tier || 'Member')}</div>
                <div style="font-size:var(--text-xs);color:var(--color-muted);">${Number(cust.visits || 0)} visits · ${formatMoney(cust.total_spent)} spent</div>
              </div>
              <div>
                <div class="readout-label">Available Balance</div>
                <div class="readout-val--lg" style="color:${isInsufficient ? 'var(--color-bad)' : 'var(--color-ink)'};">${formatMoney(bal)}</div>
                ${isInsufficient ? `<span class="badge badge-bad">Insufficient</span>` : `<span class="badge badge-ok">Healthy</span>`}
              </div>
            </div>

            ${activeTable ? `
              <div class="alert-box alert-box--cool" style="margin-bottom:var(--space-md);">
                ${icon('clock', 16)}
                <span>Currently playing on <strong>${escapeHtml(activeTable.name)}</strong> (${escapeHtml(activeTable.type)}).</span>
              </div>
            ` : ''}

            <div style="display:flex;gap:var(--space-xs);flex-wrap:wrap;margin-bottom:var(--space-md);">
              ${!isBlocked ? `<button type="button" id="cnt-topup-card" class="btn btn-primary">${icon('wallet', 15)} Top Up Balance</button>` : ''}
              <button type="button" id="cnt-tap-another" class="btn ${isBlocked ? 'btn-primary' : ''}">${icon('rfid', 15)} Tap Another Card</button>
              <a href="#/customer/${encodeURIComponent(cust.id)}" class="btn">Open Customer Profile</a>
              <a href="#/cards" class="btn">Manage in Cards</a>
            </div>

            <h4 style="font-size:var(--text-sm);margin-bottom:var(--space-xs);">Recent Wallet Transactions</h4>
            ${state.detailLoading ? `
              <div style="display:flex;align-items:center;gap:var(--space-xs);color:var(--color-muted);font-size:var(--text-sm);">
                <span class="spinner" aria-hidden="true"></span> Loading transactions…
              </div>
            ` : state.detail?.ledger?.length ? `
              <div class="table-wrap">
                <table class="data-table">
                  <thead><tr><th>Time</th><th>Type</th><th>Method</th><th>Amount</th><th>Balance</th></tr></thead>
                  <tbody>
                    ${state.detail.ledger.slice(0, 5).map((entry) => `
                      <tr>
                        <td class="mono" style="font-size:var(--text-xs);">${escapeHtml(formatDateTime(entry.time))}</td>
                        <td><span class="badge">${escapeHtml(entry.type)}</span></td>
                        <td>${escapeHtml(entry.method)}</td>
                        <td class="mono" style="color:${Number(entry.amount) >= 0 ? 'var(--color-ok)' : 'var(--color-bad)'};">
                          ${Number(entry.amount) >= 0 ? '+' : ''}${formatMoney(entry.amount)}
                        </td>
                        <td class="mono">${formatMoney(entry.balance_after)}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            ` : `<p style="font-size:var(--text-sm);color:var(--color-muted);">No wallet transactions recorded yet.</p>`}
          ` : `
            <div class="member-readout">
              <div>
                <div class="readout-label">Card Label</div>
                <div class="readout-val">${escapeHtml(card.customer)}</div>
              </div>
              <div>
                <div class="readout-label">Card UID</div>
                <div class="readout-val mono">${escapeHtml(card.uid)}</div>
              </div>
              <div>
                <div class="readout-label">Status</div>
                <span class="badge ${isBlocked ? 'badge-bad' : 'badge-ok'}">${escapeHtml(card.status)}</span>
              </div>
              <div>
                <div class="readout-label">Card Balance</div>
                <div class="readout-val--lg">${formatMoney(bal)}</div>
              </div>
            </div>
            <div style="display:flex;gap:var(--space-xs);flex-wrap:wrap;">
              <button type="button" id="cnt-tap-another" class="btn btn-primary">${icon('rfid', 15)} Tap Another Card</button>
              <a href="#/cards" class="btn">Manage in Cards</a>
            </div>
          `}
        </section>

        <aside class="panel-recessed">
          <h3 style="margin-bottom:var(--space-sm);">Card Verification Summary</h3>
          <div class="receipt-row"><span>UID</span><span class="mono">${escapeHtml(card.uid)}</span></div>
          <div class="receipt-row"><span>Issued Date</span><span class="mono">${escapeHtml(card.issued_at || '—')}</span></div>
          <div class="receipt-row"><span>Minimum Recommended</span><span class="mono">${formatMoney(minRequiredBalance)}</span></div>
          <div class="receipt-row"><span>Balance Check</span><span class="badge ${isInsufficient ? 'badge-bad' : 'badge-ok'}">${isInsufficient ? 'Insufficient' : 'OK'}</span></div>
        </aside>
      </div>
    `;
  };

  const draw = () => {
    let viewHtml = '';
    if (state.mode === 'waiting') viewHtml = renderWaitingView();
    else if (state.mode === 'new-card') viewHtml = renderNewCardView();
    else if (state.mode === 'issued') viewHtml = renderIssuedView();
    else if (state.mode === 'existing-card') viewHtml = renderExistingCardView();

    container.innerHTML = `
      <div id="counter-workspace">
        <div class="page-head">
          <div>
            <h2>Counter</h2>
            <p class="page-sub">Tap an RFID card to register a new customer or inspect an existing member's details and balance.</p>
          </div>
          <div class="page-actions">
            <span class="badge badge-cool">${icon('rfid', 13)} Reader active</span>
          </div>
        </div>
        ${viewHtml}
      </div>
    `;

    // Waiting handlers
    if (state.mode === 'waiting') {
      const tapInput = container.querySelector('#cnt-tap-input');
      const submitTap = () => {
        void handleCardTap(tapInput?.value || '');
      };
      container.querySelector('#cnt-tap-go')?.addEventListener('click', submitTap);
      container.querySelector('#cnt-sim-tap')?.addEventListener('click', openSimulateTapModal);
      tapInput?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          submitTap();
        }
      });
      tapInput?.focus();
    }

    // New customer form handlers
    if (state.mode === 'new-card') {
      container.querySelector('#cnt-back-tap')?.addEventListener('click', resetToWaiting);
      const nameInput = container.querySelector('#nc-name');
      const phoneInput = container.querySelector('#nc-phone');
      const balInput = container.querySelector('#nc-balance');

      nameInput?.addEventListener('input', (e) => {
        const cleaned = e.target.value.replace(/[^A-Za-z\s]/g, '');
        if (e.target.value !== cleaned) e.target.value = cleaned;
        state.name = cleaned;
        const summaryName = container.querySelector('#nc-summary-name');
        if (summaryName) summaryName.textContent = cleaned.trim() || '—';
      });
      phoneInput?.addEventListener('input', (e) => {
        const cleaned = e.target.value.replace(/\D/g, '').slice(0, 10);
        if (e.target.value !== cleaned) e.target.value = cleaned;
        state.phone = cleaned;
        const summaryPhone = container.querySelector('#nc-summary-phone');
        if (summaryPhone) summaryPhone.textContent = cleaned || '—';
      });
      balInput?.addEventListener('input', (e) => {
        state.balance = Number(e.target.value || 0);
        const summaryBal = container.querySelector('#nc-summary-balance');
        if (summaryBal) summaryBal.textContent = formatMoney(state.balance);
      });
      container.querySelectorAll('.nc-preset').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.balance = Number(btn.dataset.amt);
          draw();
        });
      });

      const openCreateConfirmModal = (name, phone, card_uid, balance) => {
        const root = document.getElementById('modal-root');
        if (!root) return;
        const close = () => { root.innerHTML = ''; };
        root.innerHTML = `
          <div class="modal-backdrop" id="nc-confirm-backdrop">
            <div class="modal-box" style="max-width:440px;" role="dialog" aria-modal="true" aria-labelledby="nc-confirm-title">
              <div class="modal-header">
                <h3 id="nc-confirm-title">Confirm Customer & Issue Card</h3>
                <button type="button" class="btn btn-sm" id="nc-confirm-close" aria-label="Close">${icon('close', 14)}</button>
              </div>
              <p style="font-size:var(--text-sm);color:var(--color-muted);margin-bottom:var(--space-sm);">
                Please verify the customer details before creating the account and issuing the RFID card.
              </p>
              <div class="receipt-box" style="margin-bottom:var(--space-md);">
                <div class="receipt-row"><span>Full Name</span><strong>${escapeHtml(name)}</strong></div>
                <div class="receipt-row"><span>Phone Number</span><span class="mono">${escapeHtml(phone)}</span></div>
                <div class="receipt-row"><span>RFID Card UID</span><span class="mono">${escapeHtml(card_uid)}</span></div>
                <div class="receipt-row"><span>Initial Balance</span><strong class="mono">${formatMoney(balance)}</strong></div>
              </div>
              <div style="display:flex;justify-content:flex-end;gap:var(--space-xs);">
                <button type="button" class="btn" id="nc-confirm-cancel">Cancel</button>
                <button type="button" class="btn btn-primary" id="nc-confirm-go">${icon('check', 15)} Confirm</button>
              </div>
            </div>
          </div>
        `;
        root.querySelector('#nc-confirm-close').addEventListener('click', close);
        root.querySelector('#nc-confirm-cancel').addEventListener('click', close);
        root.querySelector('#nc-confirm-backdrop').addEventListener('click', (e) => {
          if (e.target.id === 'nc-confirm-backdrop') close();
        });
        root.querySelector('#nc-confirm-go').addEventListener('click', async (event) => {
          const confirmBtn = event.currentTarget;
          confirmBtn.disabled = true;
          confirmBtn.setAttribute('aria-busy', 'true');
          state.submitting = true;
          state.error = '';
          try {
            await apiPost('customers.php', { name, phone, card_uid, balance });
            await refreshAll();
            close();
            playSound('success');
            state.mode = 'issued';
            state.receipt = { name, phone, uid: card_uid, balance };
            showToast(`Issued ${card_uid} to ${name}`);
          } catch (err) {
            close();
            playSound('error');
            state.error = err instanceof Error ? err.message : 'Could not issue card';
          } finally {
            state.submitting = false;
            draw();
          }
        });
      };

      container.querySelector('#nc-submit')?.addEventListener('click', () => {
        const name = state.name.trim().replace(/\s+/g, ' ');
        const phone = state.phone.trim();
        const card_uid = state.uid;
        const balance = Number(state.balance || 0);

        if (!name) {
          state.error = 'Customer full name is required.';
          draw();
          return;
        }
        if (!/^[A-Za-z]+(?:\s+[A-Za-z]+)*$/.test(name)) {
          state.error = 'Customer name must contain only letters and spaces.';
          draw();
          return;
        }
        if (!phone) {
          state.error = 'Phone number is required.';
          draw();
          return;
        }
        if (!/^\d{1,10}$/.test(phone)) {
          state.error = 'Phone number must contain only digits (up to 10 digits).';
          draw();
          return;
        }
        if (!Number.isFinite(balance) || balance < 0) {
          state.error = 'Initial balance cannot be negative.';
          draw();
          return;
        }

        state.error = '';
        openCreateConfirmModal(name, phone, card_uid, balance);
      });

      nameInput?.focus();
    }

    // Issued receipt handlers
    if (state.mode === 'issued') {
      container.querySelector('#cnt-next-card')?.addEventListener('click', resetToWaiting);
    }

    // Existing card handlers
    if (state.mode === 'existing-card') {
      container.querySelector('#cnt-back-tap')?.addEventListener('click', resetToWaiting);
      container.querySelector('#cnt-tap-another')?.addEventListener('click', resetToWaiting);
      container.querySelector('#cnt-topup-card')?.addEventListener('click', () => {
        if (!state.customer) return;
        void openTopupModal(state.customer, async () => {
          await handleCardTap(state.card.uid);
        });
      });
    }
  };

  activeTapListener = (event) => {
    if (!container.querySelector('#counter-workspace')) {
      window.removeEventListener('snooker:rfid-tap', activeTapListener);
      activeTapListener = null;
      return;
    }
    const uid = event.detail?.uid;
    if (!uid) return;
    event.preventDefault();
    void handleCardTap(uid);
  };
  window.addEventListener('snooker:rfid-tap', activeTapListener);

  const prefillUid = getUidFromHash();
  if (prefillUid) {
    void handleCardTap(prefillUid);
  } else {
    draw();
  }
}
