import { apiGet, apiPost, DEMO_STATE } from '../data.js';
import { icon } from '../icons.js';
import { openSimulateTapModal } from '../tapModal.js';
import { escapeHtml, formatDateTime, formatMoney, playSound, showToast } from '../utils.js';

let activeWsTapListener = null;

export async function renderWinnerStays(container) {
  if (activeWsTapListener) {
    window.removeEventListener('snooker:rfid-tap', activeWsTapListener);
    activeWsTapListener = null;
  }

  const [data, customers, cards] = await Promise.all([
    apiGet('winner_stays.php'),
    apiGet('customers.php'),
    apiGet('cards.php'),
  ]);
  DEMO_STATE.customers = customers;
  DEMO_STATE.cards = cards;

  const wsTable = data.table || {};
  const history = data.history || [];
  const wins = new Map();
  history.forEach((frame) => wins.set(frame.winner, (wins.get(frame.winner) || 0) + 1));
  const leaderboard = [...wins.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);

  const state = {
    player1: null,
    player2: null,
    activeSlot: 1, // 1 or 2 — which player receives the next card tap
    rate: Number(wsTable.frame_rate || 60),
    p1Wins: 0,
    p2Wins: 0,
    p1Paid: false,
    p2Paid: false,
    p1Paying: false,
    p2Paying: false,
    error: '',
  };

  const refreshRegistry = async () => {
    try {
      const [nextCustomers, nextCards] = await Promise.all([
        apiGet('customers.php'),
        apiGet('cards.php'),
      ]);
      DEMO_STATE.customers = nextCustomers;
      DEMO_STATE.cards = nextCards;
      customers.splice(0, customers.length, ...nextCustomers);
      cards.splice(0, cards.length, ...nextCards);
    } catch {
      // keep currently loaded arrays if offline
    }
  };

  const assignTappedCard = async (rawUid, targetSlot = state.activeSlot) => {
    const uid = String(rawUid || '').trim().toUpperCase();
    if (!uid) {
      state.error = 'Tap or enter a valid RFID card UID.';
      draw();
      return;
    }

    await refreshRegistry();
    const card = cards.find((c) => c.uid.toUpperCase() === uid);
    const cust = customers.find((m) => m.card_uid && m.card_uid.toUpperCase() === uid);

    if (!card || !cust) {
      playSound('error');
      state.error = `Card ${uid} is unregistered or not linked to a customer.`;
      showToast(state.error, true);
      draw();
      return;
    }
    if (card.status !== 'active') {
      playSound('error');
      state.error = `Card ${uid} (${cust.name}) is ${card.status}.`;
      showToast(state.error, true);
      draw();
      return;
    }

    const otherPlayer = targetSlot === 1 ? state.player2 : state.player1;
    if (otherPlayer && otherPlayer.id === cust.id) {
      playSound('error');
      state.error = `${cust.name} is already tapped as Player ${targetSlot === 1 ? 2 : 1}. Tap a different card.`;
      showToast(state.error, true);
      draw();
      return;
    }

    state.error = '';
    playSound('success');
    if (targetSlot === 1) {
      state.player1 = { ...cust };
      state.p1Paid = false;
      if (!state.player2) state.activeSlot = 2;
    } else {
      state.player2 = { ...cust };
      state.p2Paid = false;
      if (!state.player1) state.activeSlot = 1;
    }
    showToast(`Player ${targetSlot}: ${cust.name} (${uid})`);
    draw();
  };

  const openPayConfirmModal = (slotNumber) => {
    const isP1 = slotNumber === 1;
    const cust = isP1 ? state.player1 : state.player2;
    const lostFrames = isP1 ? Math.max(0, Number(state.p2Wins || 0)) : Math.max(0, Number(state.p1Wins || 0));
    const rate = Math.max(0, Number(state.rate || 0));
    const amount = lostFrames * rate;

    if (!state.player1 || !state.player2) {
      showToast('Tap cards for both Player 1 and Player 2 first.', true);
      return;
    }
    if (state.player1.id === state.player2.id) {
      showToast('Player 1 and Player 2 must be different players.', true);
      return;
    }
    if (!cust || amount <= 0) return;

    const currentBal = Number(cust.balance || 0);
    if (currentBal < amount) {
      playSound('error');
      showToast(`Insufficient balance for ${cust.name} (${formatMoney(currentBal)}). Need ${formatMoney(amount)}.`, true);
      return;
    }

    const root = document.getElementById('modal-root');
    if (!root) return;
    const close = () => { root.innerHTML = ''; };
    const afterBal = currentBal - amount;

    root.innerHTML = `
      <div class="modal-backdrop" id="ws-pay-backdrop">
        <div class="modal-box" style="max-width:440px;" role="dialog" aria-modal="true" aria-labelledby="ws-pay-title">
          <div class="modal-header">
            <h3 id="ws-pay-title">Confirm Payment — Player ${slotNumber}</h3>
            <button type="button" class="btn btn-sm" id="ws-pay-close" aria-label="Close">${icon('close', 14)}</button>
          </div>
          <p style="font-size:var(--text-sm);color:var(--color-muted);margin-bottom:var(--space-sm);">
            Confirm wallet debit for <strong>${escapeHtml(cust.name)}</strong>.
          </p>
          <div class="receipt-box" style="margin-bottom:var(--space-md);">
            <div class="receipt-row"><span>Player ${slotNumber}</span><strong>${escapeHtml(cust.name)}</strong></div>
            <div class="receipt-row"><span>Card UID</span><span class="mono">${escapeHtml(cust.card_uid || '—')}</span></div>
            <div class="receipt-row"><span>Frames Lost</span><span class="mono">${lostFrames} × ${formatMoney(rate)}</span></div>
            <div class="receipt-row"><span><strong>Amount to Pay</strong></span><strong class="mono">${formatMoney(amount)}</strong></div>
            <div class="receipt-row"><span>Current Balance</span><span class="mono">${formatMoney(currentBal)}</span></div>
            <div class="receipt-row"><span>Balance After Payment</span><strong class="mono">${formatMoney(afterBal)}</strong></div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:var(--space-xs);">
            <button type="button" class="btn" id="ws-pay-cancel">Cancel</button>
            <button type="button" class="btn btn-primary" id="ws-pay-confirm">${icon('check', 15)} Confirm Pay ${formatMoney(amount)}</button>
          </div>
        </div>
      </div>
    `;

    root.querySelector('#ws-pay-close').addEventListener('click', close);
    root.querySelector('#ws-pay-cancel').addEventListener('click', close);
    root.querySelector('#ws-pay-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'ws-pay-backdrop') close();
    });

    root.querySelector('#ws-pay-confirm').addEventListener('click', async (event) => {
      const btn = event.currentTarget;
      btn.disabled = true;
      btn.setAttribute('aria-busy', 'true');
      if (isP1) state.p1Paying = true;
      else state.p2Paying = true;

      try {
        const res = await apiPost('winner_stays.php', {
          action: 'settle',
          customer_id: cust.id,
          amount,
          reason: `Winner Stays Settlement (${lostFrames} lost ${lostFrames === 1 ? 'frame' : 'frames'})`,
        });
        await refreshRegistry();
        cust.balance = Number(res.balance);
        if (isP1) state.p1Paid = true;
        else state.p2Paid = true;
        playSound('success');
        close();
        showToast(`${cust.name} paid ${formatMoney(amount)}. New balance: ${formatMoney(res.balance)}`);
      } catch (err) {
        playSound('error');
        close();
        showToast(err instanceof Error ? err.message : 'Settlement failed', true);
      } finally {
        if (isP1) state.p1Paying = false;
        else state.p2Paying = false;
        draw();
      }
    });
  };

  const renderPlayerTapCard = (slot) => {
    const player = slot === 1 ? state.player1 : state.player2;
    const isListening = state.activeSlot === slot;
    const zoneClass = player ? 'rfid-zone--verified' : (isListening ? 'rfid-zone--listening' : '');

    return `
      <div class="rfid-zone ${zoneClass}" data-slot-card="${slot}" style="cursor:pointer;">
        <div class="rfid-zone-head" style="margin-bottom:var(--space-sm);">
          <div class="rfid-status-row">
            <div class="rfid-icon-box">${icon('rfid', 18)}</div>
            <div>
              <strong>Player ${slot}</strong>
              <div style="font-size:var(--text-xs);color:var(--color-muted);">
                ${player
                  ? `${escapeHtml(player.card_uid)} · Balance: ${formatMoney(player.balance)}`
                  : isListening
                    ? 'Ready — tap RFID card on reader now'
                    : 'Click to target this slot and tap card'}
              </div>
            </div>
          </div>
          <span class="badge ${player ? 'badge-ok' : isListening ? 'badge-cool' : ''}">
            ${player ? 'Verified' : isListening ? 'Listening' : 'Waiting'}
          </span>
        </div>

        ${player ? `
          <div class="panel-recessed" style="display:flex;justify-content:space-between;align-items:center;gap:var(--space-sm);">
            <div>
              <div class="readout-val">${escapeHtml(player.name)}</div>
              <div class="mono" style="font-size:var(--text-xs);color:var(--color-muted);">Balance: ${formatMoney(player.balance)}</div>
            </div>
            <button type="button" class="btn btn-sm ws-clear-player" data-clear-slot="${slot}">Change Card</button>
          </div>
        ` : `
          <div style="display:flex;gap:var(--space-xs);flex-wrap:wrap;">
            <input id="ws-uid-${slot}" class="input mono" style="flex:1;min-width:140px;" placeholder="Tap card or enter UID…" autocomplete="off" />
            <button type="button" class="btn btn-primary btn-sm ws-manual-tap" data-tap-slot="${slot}">Tap</button>
            <button type="button" class="btn btn-sm ws-sim-tap" data-sim-slot="${slot}">${icon('rfid', 13)} Simulate</button>
          </div>
        `}
      </div>
    `;
  };

  const updateSettlementDisplay = () => {
    const p1Wins = Math.max(0, Number(state.p1Wins || 0));
    const p2Wins = Math.max(0, Number(state.p2Wins || 0));
    const rate = Math.max(0, Number(state.rate || 0));
    const totalGames = p1Wins + p2Wins;
    const p1Owes = p2Wins * rate;
    const p2Owes = p1Wins * rate;

    const p1Name = state.player1 ? state.player1.name : 'Player 1';
    const p2Name = state.player2 ? state.player2.name : 'Player 2';
    const bothReady = Boolean(state.player1 && state.player2 && state.player1.id !== state.player2.id);

    const totalGamesEl = container.querySelector('#lg-total-games');
    const p1PayLabel = container.querySelector('#lg-p1-pay-label');
    const p2PayLabel = container.querySelector('#lg-p2-pay-label');
    const p1AmountEl = container.querySelector('#lg-p1-amount');
    const p2AmountEl = container.querySelector('#lg-p2-amount');
    const payP1Btn = container.querySelector('#lg-pay-p1');
    const payP2Btn = container.querySelector('#lg-pay-p2');

    if (totalGamesEl) totalGamesEl.textContent = String(totalGames);
    if (p1PayLabel) p1PayLabel.textContent = `${p1Name} Pays (Lost ${p2Wins} ${p2Wins === 1 ? 'frame' : 'frames'})`;
    if (p2PayLabel) p2PayLabel.textContent = `${p2Name} Pays (Lost ${p1Wins} ${p1Wins === 1 ? 'frame' : 'frames'})`;
    if (p1AmountEl) p1AmountEl.textContent = formatMoney(p1Owes);
    if (p2AmountEl) p2AmountEl.textContent = formatMoney(p2Owes);

    if (payP1Btn) {
      payP1Btn.disabled = !bothReady || state.p1Paid || state.p1Paying || p1Owes <= 0;
      payP1Btn.textContent = state.p1Paid ? 'Paid' : (state.p1Paying ? 'Paying…' : `Pay ${formatMoney(p1Owes)}`);
    }
    if (payP2Btn) {
      payP2Btn.disabled = !bothReady || state.p2Paid || state.p2Paying || p2Owes <= 0;
      payP2Btn.textContent = state.p2Paid ? 'Paid' : (state.p2Paying ? 'Paying…' : `Pay ${formatMoney(p2Owes)}`);
    }
  };

  const draw = () => {
    container.innerHTML = `
      <div id="winner-stays-workspace">
        <div class="page-head">
          <div>
            <h2>Winner Stays</h2>
            <p class="page-sub">Tap RFID cards for Player 1 and Player 2, enter frame wins, and settle balances.</p>
          </div>
          <div class="page-actions">
            <span class="badge badge-cool">${escapeHtml(wsTable.name || 'Table 4')} · ${formatMoney(state.rate)} / frame</span>
          </div>
        </div>

        <section class="panel" style="margin-bottom:var(--space-md);">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:var(--space-md);gap:var(--space-sm);flex-wrap:wrap;">
            <div>
              <h3 class="panel-title">Winner Stays Settlement</h3>
              <p class="panel-desc" style="margin-bottom:0;">Tap cards for both players, enter each player's frame wins, and confirm payment.</p>
            </div>
            <button type="button" id="lg-reset" class="btn btn-sm">Reset</button>
          </div>

          ${state.error ? `
            <div class="alert-box alert-box--error" style="margin-bottom:var(--space-md);" role="alert">
              ${icon('alert', 16)}
              <span>${escapeHtml(state.error)}</span>
            </div>
          ` : ''}

          <div class="grid-2" style="margin-bottom:var(--space-md);">
            ${renderPlayerTapCard(1)}
            ${renderPlayerTapCard(2)}
          </div>

          <div class="grid-4" style="margin-bottom:var(--space-md);align-items:end;">
            <div class="field" style="margin:0;">
              <label for="lg-p1-wins">Player 1 Wins</label>
              <input id="lg-p1-wins" type="number" min="0" step="1" class="input mono" value="${escapeHtml(state.p1Wins)}" />
            </div>
            <div class="field" style="margin:0;">
              <label for="lg-p2-wins">Player 2 Wins</label>
              <input id="lg-p2-wins" type="number" min="0" step="1" class="input mono" value="${escapeHtml(state.p2Wins)}" />
            </div>
            <div class="field" style="margin:0;">
              <label for="lg-rate">Frame Price (₹)</label>
              <input id="lg-rate" type="number" min="1" step="1" class="input mono" value="${escapeHtml(state.rate)}" />
            </div>
            <div class="panel-recessed" style="display:flex;flex-direction:column;justify-content:center;">
              <span class="kpi-label">Total Frames</span>
              <span id="lg-total-games" class="kpi-value mono">0</span>
            </div>
          </div>

          <div class="grid-2">
            <div class="panel-recessed" style="display:flex;justify-content:space-between;align-items:center;gap:var(--space-sm);">
              <div>
                <div class="readout-label" id="lg-p1-pay-label">Player 1 Pays</div>
                <div id="lg-p1-amount" class="readout-val--lg">₹0</div>
              </div>
              <button type="button" id="lg-pay-p1" class="btn btn-primary btn-sm" disabled>Pay ₹0</button>
            </div>
            <div class="panel-recessed" style="display:flex;justify-content:space-between;align-items:center;gap:var(--space-sm);">
              <div>
                <div class="readout-label" id="lg-p2-pay-label">Player 2 Pays</div>
                <div id="lg-p2-amount" class="readout-val--lg">₹0</div>
              </div>
              <button type="button" id="lg-pay-p2" class="btn btn-primary btn-sm" disabled>Pay ₹0</button>
            </div>
          </div>
        </section>

        <div class="grid-2">
          <section class="panel">
            <h3 style="margin-bottom:var(--space-sm);">Recent Frames</h3>
            ${history.length ? `<div class="table-wrap"><table class="data-table">
              <thead><tr><th>Time</th><th>Winner</th><th>Challenger</th><th>Fee</th><th>Streak</th></tr></thead>
              <tbody>${history.map((frame) => `<tr>
                <td class="mono" style="font-size:var(--text-xs);">${escapeHtml(formatDateTime(frame.played_at))}</td>
                <td><strong>${escapeHtml(frame.winner)}</strong></td>
                <td>${escapeHtml(frame.loser)}</td>
                <td class="mono">${formatMoney(frame.amount)}</td>
                <td class="mono">${Number(frame.streak)}</td>
              </tr>`).join('')}</tbody>
            </table></div>` : '<p style="color:var(--color-muted);font-size:var(--text-sm);">No recorded frames yet.</p>'}
          </section>

          <section class="panel">
            <h3 style="margin-bottom:var(--space-sm);">Frame Wins Leaderboard</h3>
            ${leaderboard.length ? leaderboard.map(([name, count], index) => `
              <div class="receipt-row">
                <strong>#${index + 1} ${escapeHtml(name)}</strong>
                <span class="badge">${count} wins</span>
              </div>`).join('') : '<p style="color:var(--color-muted);font-size:var(--text-sm);">Leaderboard appears after a frame is recorded.</p>'}
          </section>
        </div>
      </div>
    `;

    // Slot selection & tap controls
    container.querySelectorAll('[data-slot-card]').forEach((cardEl) => {
      cardEl.addEventListener('click', (e) => {
        if (e.target.closest('button, input')) return;
        const slot = Number(cardEl.dataset.slotCard);
        if (state.activeSlot !== slot) {
          state.activeSlot = slot;
          draw();
        }
      });
    });

    container.querySelectorAll('.ws-clear-player').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const slot = Number(btn.dataset.clearSlot);
        if (slot === 1) {
          state.player1 = null;
          state.p1Paid = false;
        } else {
          state.player2 = null;
          state.p2Paid = false;
        }
        state.activeSlot = slot;
        state.error = '';
        draw();
      });
    });

    container.querySelectorAll('.ws-manual-tap').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = Number(btn.dataset.tapSlot);
        const input = container.querySelector(`#ws-uid-${slot}`);
        state.activeSlot = slot;
        void assignTappedCard(input?.value || '', slot);
      });
    });

    [1, 2].forEach((slot) => {
      const uidInput = container.querySelector(`#ws-uid-${slot}`);
      uidInput?.addEventListener('focus', () => {
        state.activeSlot = slot;
      });
      uidInput?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          state.activeSlot = slot;
          void assignTappedCard(uidInput.value, slot);
        }
      });
    });

    container.querySelectorAll('.ws-sim-tap').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeSlot = Number(btn.dataset.simSlot);
        void openSimulateTapModal();
      });
    });

    // Wins and rate inputs
    const p1WinsEl = container.querySelector('#lg-p1-wins');
    const p2WinsEl = container.querySelector('#lg-p2-wins');
    const rateEl = container.querySelector('#lg-rate');

    p1WinsEl.addEventListener('input', (e) => {
      state.p1Wins = Math.max(0, Number(e.target.value || 0));
      state.p2Paid = false;
      updateSettlementDisplay();
    });
    p2WinsEl.addEventListener('input', (e) => {
      state.p2Wins = Math.max(0, Number(e.target.value || 0));
      state.p1Paid = false;
      updateSettlementDisplay();
    });
    rateEl.addEventListener('input', (e) => {
      state.rate = Math.max(0, Number(e.target.value || 0));
      state.p1Paid = false;
      state.p2Paid = false;
      updateSettlementDisplay();
    });

    container.querySelector('#lg-pay-p1').addEventListener('click', () => {
      openPayConfirmModal(1);
    });
    container.querySelector('#lg-pay-p2').addEventListener('click', () => {
      openPayConfirmModal(2);
    });

    container.querySelector('#lg-reset').addEventListener('click', () => {
      state.player1 = null;
      state.player2 = null;
      state.activeSlot = 1;
      state.p1Wins = 0;
      state.p2Wins = 0;
      state.p1Paid = false;
      state.p2Paid = false;
      state.error = '';
      draw();
    });

    updateSettlementDisplay();
  };

  activeWsTapListener = (event) => {
    if (!container.querySelector('#winner-stays-workspace')) {
      window.removeEventListener('snooker:rfid-tap', activeWsTapListener);
      activeWsTapListener = null;
      return;
    }
    const uid = event.detail?.uid;
    if (!uid) return;
    event.preventDefault();
    void assignTappedCard(uid, state.activeSlot);
  };
  window.addEventListener('snooker:rfid-tap', activeWsTapListener);

  draw();
}
