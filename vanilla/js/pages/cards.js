import { apiGet, apiPost, DEMO_STATE } from '../data.js';
import { icon } from '../icons.js';
import { openTopupModal } from '../topupModal.js';
import { escapeHtml, formatMoney, playSound, showToast } from '../utils.js';

function openReplaceCardModal(oldUid, customerName, onDone) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  let newUid = '';
  let tapListener = null;

  const cleanup = () => {
    if (tapListener) {
      window.removeEventListener('snooker:rfid-tap', tapListener);
      tapListener = null;
    }
    root.innerHTML = '';
  };

  const draw = () => {
    const cleanUid = newUid.trim().toUpperCase();
    const conflict = cleanUid ? DEMO_STATE.cards.find((c) => c.uid.toUpperCase() === cleanUid) : null;

    root.innerHTML = `
      <div class="modal-backdrop" id="rep-backdrop">
        <div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="rep-title">
          <div class="modal-header">
            <div>
              <h3 id="rep-title">Replace Card</h3>
              <p style="font-size:var(--text-xs);color:var(--color-muted);margin-top:var(--space-3xs);">Transfers balance from ${escapeHtml(oldUid)} (${escapeHtml(customerName)}) to a new card.</p>
            </div>
            <button type="button" class="btn btn-sm" id="rep-close" aria-label="Close">${icon('close', 14)}</button>
          </div>
          <div class="field">
            <label for="rep-new-uid">New Card UID (tap blank card or enter UID)</label>
            <input id="rep-new-uid" class="input mono" maxlength="40" placeholder="e.g. RFID-1090" value="${escapeHtml(newUid)}" aria-invalid="${conflict ? 'true' : 'false'}" />
            <div class="field-help ${conflict ? 'field-help--error' : ''}">
              ${conflict ? `UID ${escapeHtml(cleanUid)} is already assigned to ${escapeHtml(conflict.customer)}.` : 'Old card will be permanently marked as replaced.'}
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:var(--space-xs);margin-top:var(--space-md);">
            <button type="button" class="btn" id="rep-cancel">Cancel</button>
            <button type="button" class="btn btn-primary" id="rep-submit" ${!cleanUid || Boolean(conflict) || cleanUid === oldUid ? 'disabled' : ''}>Confirm Replacement</button>
          </div>
        </div>
      </div>
    `;

    root.querySelector('#rep-close').addEventListener('click', cleanup);
    root.querySelector('#rep-cancel').addEventListener('click', cleanup);
    root.querySelector('#rep-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'rep-backdrop') cleanup();
    });
    const input = root.querySelector('#rep-new-uid');
    input.addEventListener('input', (e) => {
      newUid = e.target.value;
      draw();
      const next = root.querySelector('#rep-new-uid');
      if (next) {
        next.focus();
        next.setSelectionRange(newUid.length, newUid.length);
      }
    });
    root.querySelector('#rep-submit').addEventListener('click', async (event) => {
      const btn = event.currentTarget;
      btn.disabled = true;
      try {
        await apiPost('cards.php', {
          action: 'replace',
          old_uid: oldUid,
          new_uid: cleanUid,
        });
        playSound('success');
        cleanup();
        showToast(`Card replaced with ${cleanUid}`);
        onDone();
      } catch (err) {
        playSound('error');
        btn.disabled = false;
        showToast(err instanceof Error ? err.message : 'Could not replace card', true);
      }
    });
  };

  tapListener = (event) => {
    if (!root.querySelector('#rep-backdrop')) return;
    event.preventDefault();
    newUid = event.detail?.uid || '';
    draw();
  };
  window.addEventListener('snooker:rfid-tap', tapListener);
  draw();
}

function openDeleteCardModal(uid, customerName, onDeleted) {
  const root = document.getElementById('modal-root');
  if (!root) return;

  const close = () => { root.innerHTML = ''; };

  root.innerHTML = `
    <div class="modal-backdrop" id="del-card-backdrop">
      <div class="modal-box" style="max-width:440px;" role="dialog" aria-modal="true" aria-labelledby="del-card-title">
        <div class="modal-header">
          <h3 id="del-card-title">Delete Card</h3>
          <button type="button" class="btn btn-sm" id="del-card-close" aria-label="Close">${icon('close', 14)}</button>
        </div>
        <p style="font-size:var(--text-sm);margin-bottom:var(--space-sm);">
          Delete card <span class="mono"><strong>${escapeHtml(uid)}</strong></span>${customerName && customerName !== 'Unassigned' ? ` linked to <strong>${escapeHtml(customerName)}</strong>` : ''}?
        </p>
        <p style="font-size:var(--text-xs);color:var(--color-muted);margin-bottom:var(--space-md);">
          The card will be permanently removed from the registry and unlinked from the customer profile. Customer wallet history is preserved.
        </p>
        <div style="display:flex;justify-content:flex-end;gap:var(--space-xs);">
          <button type="button" class="btn" id="del-card-cancel">Cancel</button>
          <button type="button" class="btn btn-danger" id="del-card-confirm">${icon('trash', 14)} Delete Card</button>
        </div>
      </div>
    </div>
  `;

  root.querySelector('#del-card-close').addEventListener('click', close);
  root.querySelector('#del-card-cancel').addEventListener('click', close);
  root.querySelector('#del-card-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'del-card-backdrop') close();
  });

  root.querySelector('#del-card-confirm').addEventListener('click', async (event) => {
    const btn = event.currentTarget;
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    try {
      await apiPost('cards.php', { action: 'delete', uid });
      playSound('success');
      close();
      showToast(`Deleted card ${uid}`);
      onDeleted();
    } catch (err) {
      playSound('error');
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
      showToast(err instanceof Error ? err.message : 'Could not delete card', true);
    }
  });
}

export async function renderCards(container) {
  const [cards, customers] = await Promise.all([
    apiGet('cards.php'),
    apiGet('customers.php'),
  ]);
  DEMO_STATE.cards = cards;
  DEMO_STATE.customers = customers;

  let search = '';
  let statusFilter = '';
  let issueOpen = false;

  const draw = () => {
    const filtered = cards.filter((c) => {
      const matchSearch = !search || `${c.uid} ${c.customer}`.toLowerCase().includes(search.toLowerCase());
      const matchStatus = !statusFilter || c.status === statusFilter;
      return matchSearch && matchStatus;
    });

    container.innerHTML = `
      <div class="page-head">
        <div>
          <h2>Cards</h2>
          <p class="page-sub">Issue new cards, block or unblock lost cards, transfer balances, or delete unused cards.</p>
        </div>
        <div class="page-actions">
          <button type="button" id="btn-toggle-issue" class="btn btn-primary">${icon('plus', 15)} ${issueOpen ? 'Hide Issue Form' : 'Issue Card'}</button>
        </div>
      </div>

      ${issueOpen ? `
        <section class="panel" style="margin-bottom:var(--space-md);">
          <h3 class="panel-title">Issue New Card</h3>
          <p class="panel-desc">Register an unassigned card or link it to an existing customer who does not have a card.</p>
          <div style="display:flex;align-items:end;gap:var(--space-sm);flex-wrap:wrap;">
            <div class="field" style="min-width:200px;margin:0;flex:1;">
              <label for="new-card-uid">New Card UID</label>
              <input id="new-card-uid" class="input mono" maxlength="40" placeholder="Scan or enter UID" />
            </div>
            <div class="field" style="min-width:220px;margin:0;flex:1;">
              <label for="new-card-customer">Link customer (optional)</label>
              <select id="new-card-customer" class="select">
                <option value="">Unassigned</option>
                ${customers.filter((c) => !c.card_uid).map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('')}
              </select>
            </div>
            <button type="button" id="btn-issue-card" class="btn btn-primary">Confirm Issue</button>
          </div>
        </section>
      ` : ''}

      <div style="display:flex;gap:var(--space-xs);align-items:center;justify-content:space-between;margin-bottom:var(--space-md);flex-wrap:wrap;">
        <div style="display:flex;gap:var(--space-xs);flex-wrap:wrap;flex:1;">
          <input id="cards-search" class="input" style="max-width:300px;" placeholder="Filter by card UID or customer…" value="${escapeHtml(search)}" />
          <select id="cards-status-filter" class="select" style="width:auto;">
            <option value="">All statuses</option>
            <option value="active" ${statusFilter === 'active' ? 'selected' : ''}>Active</option>
            <option value="blocked" ${statusFilter === 'blocked' ? 'selected' : ''}>Blocked</option>
            <option value="lost" ${statusFilter === 'lost' ? 'selected' : ''}>Lost</option>
            <option value="replaced" ${statusFilter === 'replaced' ? 'selected' : ''}>Replaced</option>
          </select>
        </div>
        <span class="badge">${filtered.length} cards</span>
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
            ${filtered.map((c) => `
              <tr>
                <td class="mono"><strong>${escapeHtml(c.uid)}</strong></td>
                <td>${escapeHtml(c.customer)}</td>
                <td><span class="badge ${c.status === 'active' ? 'badge-ok' : c.status === 'replaced' ? '' : 'badge-bad'}">${escapeHtml(c.status)}</span></td>
                <td class="mono">${formatMoney(c.balance)}</td>
                <td class="mono">${escapeHtml(c.issued_at)}</td>
                <td>
                  <div style="display:flex;gap:var(--space-xs);flex-wrap:wrap;align-items:center;">
                    ${c.status === 'active' && c.customer !== 'Unassigned' ? `
                      <button type="button" class="btn btn-primary btn-sm topup-card" data-uid="${escapeHtml(c.uid)}">${icon('wallet', 13)} Top Up</button>
                    ` : ''}
                    ${c.status !== 'replaced' ? `
                      <button type="button" class="btn btn-sm toggle-card" data-uid="${escapeHtml(c.uid)}" data-status="${escapeHtml(c.status)}">
                        ${c.status === 'active' ? 'Block' : 'Unblock'}
                      </button>
                    ` : ''}
                    ${c.status === 'active' && c.customer !== 'Unassigned' ? `
                      <button type="button" class="btn btn-sm replace-card" data-uid="${escapeHtml(c.uid)}" data-customer="${escapeHtml(c.customer)}">Replace</button>
                    ` : ''}
                    <button type="button" class="btn btn-danger btn-sm delete-card" data-uid="${escapeHtml(c.uid)}" data-customer="${escapeHtml(c.customer)}">${icon('trash', 13)} Delete</button>
                    ${c.replaced_by ? `<span style="font-size:var(--text-xs);color:var(--color-muted);">→ ${escapeHtml(c.replaced_by)}</span>` : ''}
                  </div>
                </td>
              </tr>
            `).join('') || `<tr><td colspan="6" style="text-align:center;color:var(--color-muted);">No matching cards.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;

    container.querySelector('#btn-toggle-issue').addEventListener('click', () => {
      issueOpen = !issueOpen;
      draw();
    });

    container.querySelector('#cards-search').addEventListener('input', (e) => {
      search = e.target.value;
      draw();
      const input = container.querySelector('#cards-search');
      if (input) {
        input.focus();
        input.setSelectionRange(search.length, search.length);
      }
    });

    container.querySelector('#cards-status-filter').addEventListener('change', (e) => {
      statusFilter = e.target.value;
      draw();
    });

    container.querySelector('#btn-issue-card')?.addEventListener('click', async () => {
      const uid = container.querySelector('#new-card-uid').value.trim().toUpperCase();
      const customerId = container.querySelector('#new-card-customer').value;
      if (!uid) return showToast('Enter or scan the new card UID.', true);
      try {
        await apiPost('cards.php', { action: 'issue', uid, customer_id: customerId });
        showToast(`Issued card ${uid}`);
        void renderCards(container);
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
          void renderCards(container);
        } catch (e) {
          showToast(e instanceof Error ? e.message : 'Could not update card', true);
        }
      });
    });

    container.querySelectorAll('.topup-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = btn.dataset.uid.toUpperCase();
        const cust = customers.find((m) => m.card_uid && m.card_uid.toUpperCase() === uid);
        if (!cust) {
          showToast('No linked customer account found for this card.', true);
          return;
        }
        void openTopupModal(cust, async () => {
          await renderCards(container);
        });
      });
    });

    container.querySelectorAll('.replace-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        openReplaceCardModal(btn.dataset.uid, btn.dataset.customer, () => {
          void renderCards(container);
        });
      });
    });

    container.querySelectorAll('.delete-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        openDeleteCardModal(btn.dataset.uid, btn.dataset.customer, () => {
          void renderCards(container);
        });
      });
    });
  };

  draw();
}
