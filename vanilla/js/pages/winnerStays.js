import { apiGet, apiPost, DEMO_STATE } from '../data.js';
import { escapeHtml, formatMoney, showToast } from '../utils.js';

export async function renderWinnerStays(container) {
  const [data, customers] = await Promise.all([
    apiGet('winner_stays.php'),
    apiGet('customers.php'),
  ]);
  DEMO_STATE.customers = customers;
  const wsTable = data.table;
  const queue = data.queue || [];
  const history = data.history || [];
  const wins = new Map();
  history.forEach((frame) => wins.set(frame.winner, (wins.get(frame.winner) || 0) + 1));
  const leaderboard = [...wins.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);

  container.innerHTML = `
    <div class="grid-2">
      <div class="card">
        <div class="badge badge-accent" style="margin-bottom:8px;">CURRENT CHAMPION</div>
        <h2 style="font-size:24px;margin-bottom:4px;">${escapeHtml(wsTable.player || 'No Champion')}</h2>
        <div style="color:var(--color-muted);margin-bottom:16px;">${escapeHtml(wsTable.name)} · ${formatMoney(wsTable.frame_rate || 60)} / frame</div>
        <div class="kpi-card" style="margin-bottom:16px;">
          <span class="kpi-label">Win Streak</span>
          <span class="kpi-value mono">${wsTable.streak || 0} Frames 🔥</span>
        </div>
        <button id="btn-record-frame" class="btn btn-primary">Record Frame Win</button>
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;flex-wrap:wrap;">
          <h3>Challenger Queue</h3>
          <div style="display:flex;gap:8px;">
            <select id="queue-customer" class="select">
              <option value="">Select customer</option>
              ${DEMO_STATE.customers.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('')}
            </select>
            <button id="btn-queue-join" class="btn btn-sm">Join queue</button>
          </div>
        </div>
        ${queue.map((q) => `
          <div style="display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--color-rule);">
            <span><strong>#${q.pos} ${escapeHtml(q.name)}</strong></span>
            <span style="display:flex;gap:8px;align-items:center;">
              <span class="mono" style="color:var(--color-muted);">${escapeHtml(q.card_uid)}</span>
              <button class="btn btn-sm queue-leave" data-id="${q.id}">Remove</button>
            </span>
          </div>
        `).join('')}
      </div>
    </div>

    <div class="grid-2" style="margin-top:16px;">
      <section class="card">
        <h3 style="margin-bottom:12px;">Recent frames</h3>
        ${history.length ? `<div class="table-wrap"><table class="data-table">
          <thead><tr><th>Time</th><th>Winner</th><th>Challenger</th><th>Fee</th><th>Streak</th></tr></thead>
          <tbody>${history.map((frame) => `<tr>
            <td>${escapeHtml(new Date(frame.played_at).toLocaleString())}</td>
            <td>${escapeHtml(frame.winner)}</td>
            <td>${escapeHtml(frame.loser)}</td>
            <td class="mono">${formatMoney(frame.amount)}</td>
            <td class="mono">${Number(frame.streak)}</td>
          </tr>`).join('')}</tbody>
        </table></div>` : '<p style="color:var(--color-muted);">No recorded frames yet.</p>'}
      </section>
      <section class="card">
        <h3 style="margin-bottom:12px;">Frame wins leaderboard</h3>
        ${leaderboard.length ? leaderboard.map(([name, count], index) => `
          <div style="display:flex;justify-content:space-between;padding:9px 0;border-bottom:1px solid var(--color-rule);">
            <strong>#${index + 1} ${escapeHtml(name)}</strong><span class="badge">${count} wins</span>
          </div>`).join('') : '<p style="color:var(--color-muted);">Leaderboard appears after a frame is recorded.</p>'}
      </section>
    </div>

    <div class="card" style="margin-top:16px;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <div>
          <span class="badge badge-accent" style="margin-bottom:4px;">LOSER'S GAME SETTLEMENT</span>
          <h3>End of Game — Separate Payment</h3>
        </div>
        <button id="lg-reset" class="btn btn-sm">Reset</button>
      </div>

      <div class="grid-3" style="gap:12px;margin-bottom:16px;">
        <div class="field">
          <label>Player 1</label>
          <select id="lg-p1" class="select">
            ${DEMO_STATE.customers.map((c) => `<option value="${c.id}" ${c.name === wsTable.player ? 'selected' : ''}>${escapeHtml(c.name)} (${formatMoney(c.balance)})</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label>Player 2</label>
          <select id="lg-p2" class="select">
            ${DEMO_STATE.customers.map((c, idx) => `<option value="${c.id}" ${(queue[0] ? c.name === queue[0].name : idx === 1) ? 'selected' : ''}>${escapeHtml(c.name)} (${formatMoney(c.balance)})</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label>Frame Price (₹)</label>
          <input id="lg-rate" type="number" min="1" class="input mono" value="${Number(wsTable.frame_rate || 60)}" />
        </div>
      </div>

      <div class="grid-3" style="gap:12px;margin-bottom:16px;">
        <div class="field">
          <label>Player 1 Wins</label>
          <input id="lg-p1-wins" type="number" min="0" class="input mono" value="0" />
        </div>
        <div class="field">
          <label>Player 2 Wins</label>
          <input id="lg-p2-wins" type="number" min="0" class="input mono" value="0" />
        </div>
        <div class="kpi-card" style="justify-content:center;">
          <span class="kpi-label">Total No. of Games</span>
          <span id="lg-total-games" class="kpi-value mono">0</span>
        </div>
      </div>

      <div class="grid-2" style="gap:12px;">
        <div class="kpi-card" style="display:flex;flex-direction:row;justify-content:space-between;align-items:center;">
          <div>
            <span class="kpi-label" id="lg-p1-pay-label">Player 1 Pays (Lost 0 frames)</span>
            <span id="lg-p1-amount" class="kpi-value mono">₹0</span>
          </div>
          <button id="lg-pay-p1" class="btn btn-primary btn-sm" disabled>Pay Player 1</button>
        </div>
        <div class="kpi-card" style="display:flex;flex-direction:row;justify-content:space-between;align-items:center;">
          <div>
            <span class="kpi-label" id="lg-p2-pay-label">Player 2 Pays (Lost 0 frames)</span>
            <span id="lg-p2-amount" class="kpi-value mono">₹0</span>
          </div>
          <button id="lg-pay-p2" class="btn btn-primary btn-sm" disabled>Pay Player 2</button>
        </div>
      </div>
    </div>
  `;

  container.querySelector('#btn-record-frame').addEventListener('click', async () => {
    const frameRate = Number(wsTable.frame_rate || 60);
    try {
      await apiPost('winner_stays.php', { action: 'record_frame' });
      showToast(`Frame recorded! Loser charged ${formatMoney(frameRate)}.`);
      renderWinnerStays(container);
    } catch (e) {
      showToast(e.message, true);
    }
  });

  container.querySelector('#btn-queue-join').addEventListener('click', async () => {
    const customerId = container.querySelector('#queue-customer').value;
    if (!customerId) return showToast('Select a customer to add to the queue.', true);
    try {
      await apiPost('winner_stays.php', { action: 'join_queue', customer_id: customerId });
      showToast('Customer added to the challenger queue');
      renderWinnerStays(container);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not join queue', true);
    }
  });
  container.querySelectorAll('.queue-leave').forEach((button) => {
    button.addEventListener('click', async () => {
      try {
        await apiPost('winner_stays.php', { action: 'leave_queue', id: button.dataset.id });
        showToast('Customer removed from the queue');
        renderWinnerStays(container);
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Could not update queue', true);
      }
    });
  });

  // Loser's Game Settlement logic
  const p1El = container.querySelector('#lg-p1');
  const p2El = container.querySelector('#lg-p2');
  const rateEl = container.querySelector('#lg-rate');
  const p1WinsEl = container.querySelector('#lg-p1-wins');
  const p2WinsEl = container.querySelector('#lg-p2-wins');
  const totalGamesEl = container.querySelector('#lg-total-games');
  const p1PayLabel = container.querySelector('#lg-p1-pay-label');
  const p2PayLabel = container.querySelector('#lg-p2-pay-label');
  const p1AmountEl = container.querySelector('#lg-p1-amount');
  const p2AmountEl = container.querySelector('#lg-p2-amount');
  const payP1Btn = container.querySelector('#lg-pay-p1');
  const payP2Btn = container.querySelector('#lg-pay-p2');
  let p1Paid = false;
  let p2Paid = false;
  let p1Paying = false;
  let p2Paying = false;

  const updateSettlement = () => {
    const p1Wins = Math.max(0, Number(p1WinsEl.value || 0));
    const p2Wins = Math.max(0, Number(p2WinsEl.value || 0));
    const rate = Math.max(0, Number(rateEl.value || 0));
    const totalGames = p1Wins + p2Wins;
    const p1Owes = p2Wins * rate; // Player 1 pays for frames Player 2 won
    const p2Owes = p1Wins * rate; // Player 2 pays for frames Player 1 won

    const p1Cust = DEMO_STATE.customers.find((c) => c.id === p1El.value);
    const p2Cust = DEMO_STATE.customers.find((c) => c.id === p2El.value);
    const p1Name = p1Cust ? p1Cust.name : 'Player 1';
    const p2Name = p2Cust ? p2Cust.name : 'Player 2';

    totalGamesEl.textContent = String(totalGames);
    p1PayLabel.textContent = `${p1Name} Pays (Lost ${p2Wins} ${p2Wins === 1 ? 'frame' : 'frames'})`;
    p2PayLabel.textContent = `${p2Name} Pays (Lost ${p1Wins} ${p1Wins === 1 ? 'frame' : 'frames'})`;
    p1AmountEl.textContent = formatMoney(p1Owes);
    p2AmountEl.textContent = formatMoney(p2Owes);

    payP1Btn.disabled = p1Paid || p1Paying || p1Owes <= 0 || p1El.value === p2El.value;
    payP1Btn.textContent = p1Paid ? 'Paid ✓' : (p1Paying ? 'Paying...' : `Pay ${formatMoney(p1Owes)}`);
    payP2Btn.disabled = p2Paid || p2Paying || p2Owes <= 0 || p1El.value === p2El.value;
    payP2Btn.textContent = p2Paid ? 'Paid ✓' : (p2Paying ? 'Paying...' : `Pay ${formatMoney(p2Owes)}`);
  };

  [p1El, p2El, rateEl, p1WinsEl, p2WinsEl].forEach((el) => {
    el.addEventListener('input', updateSettlement);
    el.addEventListener('change', updateSettlement);
  });

  const payPlayer = async (playerId, amount, lostFrames, setPaying, markPaid) => {
    if (p1El.value === p2El.value) {
      return showToast('Player 1 and Player 2 must be different customers.', true);
    }
    const cust = DEMO_STATE.customers.find((c) => c.id === playerId);
    if (!cust) return showToast('Customer not found', true);
    if (Number(cust.balance) < amount) {
      return showToast(`Insufficient balance for ${cust.name} (${formatMoney(cust.balance)}). Need ${formatMoney(amount)}.`, true);
    }
    setPaying(true);
    updateSettlement();
    try {
      await apiPost('winner_stays.php', {
        action: 'settle',
        customer_id: playerId,
        amount,
        reason: `Loser's Game Settlement (${lostFrames} lost frames)`,
      });
      DEMO_STATE.customers = await apiGet('customers.php');
      markPaid();
      showToast(`${cust.name} paid ${formatMoney(amount)}!`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Settlement failed', true);
    } finally {
      setPaying(false);
      updateSettlement();
    }
  };

  payP1Btn.addEventListener('click', () => {
    const p2Wins = Math.max(0, Number(p2WinsEl.value || 0));
    const rate = Math.max(0, Number(rateEl.value || 0));
    void payPlayer(p1El.value, p2Wins * rate, p2Wins, (v) => { p1Paying = v; }, () => { p1Paid = true; });
  });

  payP2Btn.addEventListener('click', () => {
    const p1Wins = Math.max(0, Number(p1WinsEl.value || 0));
    const rate = Math.max(0, Number(rateEl.value || 0));
    void payPlayer(p2El.value, p1Wins * rate, p1Wins, (v) => { p2Paying = v; }, () => { p2Paid = true; });
  });

  container.querySelector('#lg-reset').addEventListener('click', () => {
    p1WinsEl.value = '0';
    p2WinsEl.value = '0';
    p1Paid = false;
    p2Paid = false;
    updateSettlement();
  });

  updateSettlement();
}
