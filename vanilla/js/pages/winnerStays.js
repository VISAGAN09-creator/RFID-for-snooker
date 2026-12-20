import { apiGet, apiPost, DEMO_STATE, saveDemoState } from '../data.js';
import { escapeHtml, formatMoney, showToast } from '../utils.js';

export async function renderWinnerStays(container) {
  const data = await apiGet('winner_stays.php', {
    table: DEMO_STATE.tables.find((t) => t.game_type === 'winner_stays') || DEMO_STATE.tables[3],
    queue: DEMO_STATE.queue,
  });
  const wsTable = data.table;
  const queue = data.queue || [];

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
        <h3 style="margin-bottom:12px;">Challenger Queue</h3>
        ${queue.map((q) => `
          <div style="display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--color-rule);">
            <span><strong>#${q.pos} ${escapeHtml(q.name)}</strong></span>
            <span class="mono" style="color:var(--color-muted);">${escapeHtml(q.card_uid)}</span>
          </div>
        `).join('')}
      </div>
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
    const loser = queue[0];
    if (loser) {
      const cust = DEMO_STATE.customers.find((c) => c.card_uid === loser.card_uid);
      if (cust) {
        cust.balance = Math.max(0, Number(cust.balance) - frameRate);
        DEMO_STATE.ledger.unshift({
          id: 'l' + Date.now(),
          time: new Date().toISOString(),
          customer: cust.name,
          type: 'frame',
          method: 'Wallet',
          amount: -frameRate,
          balance_after: cust.balance,
          note: `Winner Stays Loser Charge (${wsTable.name})`,
        });
      }
    }
    try {
      await apiPost('winner_stays.php', { action: 'record_frame' });
      showToast(`Frame recorded! Loser charged ${formatMoney(frameRate)}.`);
      renderWinnerStays(container);
    } catch (e) {
      showToast(e.message, true);
    }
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

    payP1Btn.disabled = p1Paid || p1Owes <= 0;
    payP1Btn.textContent = p1Paid ? 'Paid ✓' : `Pay ${formatMoney(p1Owes)}`;
    payP2Btn.disabled = p2Paid || p2Owes <= 0;
    payP2Btn.textContent = p2Paid ? 'Paid ✓' : `Pay ${formatMoney(p2Owes)}`;
  };

  [p1El, p2El, rateEl, p1WinsEl, p2WinsEl].forEach((el) => {
    el.addEventListener('input', updateSettlement);
    el.addEventListener('change', updateSettlement);
  });

  const payPlayer = (playerId, amount, lostFrames, markPaid) => {
    const cust = DEMO_STATE.customers.find((c) => c.id === playerId);
    if (!cust) return showToast('Customer not found', true);
    if (Number(cust.balance) < amount) {
      return showToast(`Insufficient balance for ${cust.name} (${formatMoney(cust.balance)}). Need ${formatMoney(amount)}.`, true);
    }
    cust.balance -= amount;
    DEMO_STATE.ledger.unshift({
      id: 'l' + Date.now(),
      time: new Date().toISOString(),
      customer: cust.name,
      type: 'frame',
      method: 'Wallet',
      amount: -amount,
      balance_after: cust.balance,
      note: `Loser's Game Settlement (${lostFrames} lost frames)`,
    });
    saveDemoState();
    markPaid();
    updateSettlement();
    showToast(`${cust.name} paid ${formatMoney(amount)}!`);
  };

  payP1Btn.addEventListener('click', () => {
    const p2Wins = Math.max(0, Number(p2WinsEl.value || 0));
    const rate = Math.max(0, Number(rateEl.value || 0));
    payPlayer(p1El.value, p2Wins * rate, p2Wins, () => { p1Paid = true; });
  });

  payP2Btn.addEventListener('click', () => {
    const p1Wins = Math.max(0, Number(p1WinsEl.value || 0));
    const rate = Math.max(0, Number(rateEl.value || 0));
    payPlayer(p2El.value, p1Wins * rate, p1Wins, () => { p2Paid = true; });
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
