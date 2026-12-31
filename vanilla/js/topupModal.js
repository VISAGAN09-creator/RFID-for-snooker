import { apiGet, apiPost } from './data.js';
import { icon } from './icons.js';
import { escapeHtml, formatMoney, generateIdempotencyKey, playSound, showToast } from './utils.js';

/**
 * Opens a wallet top-up modal for an existing customer/card,
 * showing live recharge bonus calculation from active bonus rules.
 */
export async function openTopupModal(customer, onDone) {
  const root = document.getElementById('modal-root');
  if (!root || !customer) return;

  let bonuses = [];
  try {
    bonuses = await apiGet('admin.php?type=bonuses');
  } catch {
    bonuses = [];
  }

  let amount = 500;
  let method = 'UPI';
  let submitting = false;
  let idempotencyKey = generateIdempotencyKey();

  const findBonus = (amt) => {
    const val = Number(amt);
    if (!Number.isFinite(val) || val <= 0) return null;
    return bonuses
      .filter((r) => Number(r.active) === 1 && Number(r.min_recharge) <= val)
      .sort((a, b) => Number(b.min_recharge) - Number(a.min_recharge) || Number(b.bonus_amount) - Number(a.bonus_amount))[0] || null;
  };

  const cleanup = () => {
    root.innerHTML = '';
  };

  const draw = (focusAmount = false) => {
    const numericAmt = Number(amount);
    const validAmt = Number.isFinite(numericAmt) && numericAmt > 0;
    const matchedRule = validAmt ? findBonus(numericAmt) : null;
    const bonusAmt = matchedRule ? Number(matchedRule.bonus_amount) : 0;
    const totalCredited = validAmt ? numericAmt + bonusAmt : 0;
    const currentBalance = Number(customer.balance || 0);
    const projectedBalance = currentBalance + totalCredited;

    root.innerHTML = `
      <div class="modal-backdrop" id="topup-backdrop">
        <div class="modal-box" style="max-width:480px;" role="dialog" aria-modal="true" aria-labelledby="topup-title">
          <div class="modal-header">
            <div>
              <h3 id="topup-title">Top Up Wallet</h3>
              <p style="font-size:var(--text-xs);color:var(--color-muted);margin-top:var(--space-3xs);">
                ${escapeHtml(customer.name)}${customer.card_uid ? ` · <span class="mono">${escapeHtml(customer.card_uid)}</span>` : ''}
              </p>
            </div>
            <button type="button" class="btn btn-sm" id="topup-close" aria-label="Close">${icon('close', 14)}</button>
          </div>

          <div class="panel-recessed" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:var(--space-md);">
            <span class="readout-label" style="margin:0;">Current Balance</span>
            <strong class="mono" style="font-size:var(--text-lg);">${formatMoney(currentBalance)}</strong>
          </div>

          <div class="field">
            <label for="topup-amount">Recharge Amount (₹)</label>
            <input id="topup-amount" type="number" min="1" step="1" class="input mono" value="${escapeHtml(amount)}" ${submitting ? 'disabled' : ''} />
            <div style="display:flex;gap:var(--space-xs);margin-top:var(--space-xs);flex-wrap:wrap;">
              ${[200, 500, 1000, 2000].map((preset) => `
                <button type="button" class="btn btn-sm topup-preset ${Number(amount) === preset ? 'btn-dark' : ''}" data-amt="${preset}" ${submitting ? 'disabled' : ''}>₹${preset.toLocaleString('en-IN')}</button>
              `).join('')}
            </div>
          </div>

          <div class="field">
            <label for="topup-method">Payment Method</label>
            <select id="topup-method" class="select" ${submitting ? 'disabled' : ''}>
              <option value="UPI" ${method === 'UPI' ? 'selected' : ''}>UPI</option>
              <option value="CASH" ${method === 'CASH' ? 'selected' : ''}>Cash</option>
            </select>
          </div>

          <div class="receipt-box" style="margin-bottom:var(--space-md);">
            <div class="receipt-row"><span>Recharge Amount</span><span class="mono">${formatMoney(validAmt ? numericAmt : 0)}</span></div>
            <div class="receipt-row">
              <span>Recharge Bonus${matchedRule ? ` (${escapeHtml(matchedRule.label)})` : ''}</span>
              <span class="mono" style="color:${bonusAmt > 0 ? 'var(--color-ok)' : 'var(--color-muted)'};">${bonusAmt > 0 ? `+${formatMoney(bonusAmt)}` : '₹0'}</span>
            </div>
            <div class="receipt-row"><span><strong>Total Credited</strong></span><strong class="mono">${formatMoney(totalCredited)}</strong></div>
            <div class="receipt-row"><span>New Wallet Balance</span><strong class="mono">${formatMoney(projectedBalance)}</strong></div>
          </div>

          <div style="display:flex;justify-content:flex-end;gap:var(--space-xs);">
            <button type="button" class="btn" id="topup-cancel" ${submitting ? 'disabled' : ''}>Cancel</button>
            <button type="button" class="btn btn-primary" id="topup-submit" ${!validAmt || submitting ? 'disabled' : ''}>
              ${submitting ? '<span class="spinner" aria-hidden="true"></span> Adding Balance…' : `${icon('wallet', 15)} Add ${formatMoney(totalCredited)}`}
            </button>
          </div>
        </div>
      </div>
    `;

    root.querySelector('#topup-close').addEventListener('click', () => { if (!submitting) cleanup(); });
    root.querySelector('#topup-cancel').addEventListener('click', () => { if (!submitting) cleanup(); });
    root.querySelector('#topup-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'topup-backdrop' && !submitting) cleanup();
    });

    const amountInput = root.querySelector('#topup-amount');
    amountInput.addEventListener('input', (e) => {
      amount = e.target.value;
      draw(true);
    });
    if (focusAmount) {
      amountInput.focus();
      const len = String(amountInput.value).length;
      amountInput.setSelectionRange(len, len);
    }

    root.querySelector('#topup-method').addEventListener('change', (e) => {
      method = e.target.value;
    });

    root.querySelectorAll('.topup-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        amount = Number(btn.dataset.amt);
        draw();
      });
    });

    root.querySelector('#topup-submit').addEventListener('click', async () => {
      const val = Number(amount);
      if (!Number.isFinite(val) || val <= 0) {
        showToast('Enter a valid top-up amount.', true);
        return;
      }
      submitting = true;
      draw();
      try {
        const res = await apiPost('topup.php', {
          customer_id: customer.id,
          amount: val,
          method,
          idempotency_key: idempotencyKey,
        });
        playSound('success');
        cleanup();
        const bonusNote = Number(res.bonus) > 0 ? ` (+${formatMoney(res.bonus)} bonus!)` : '';
        showToast(`Added ${formatMoney(val)} to ${customer.name}${bonusNote}. New balance: ${formatMoney(res.balance)}`);
        if (onDone) await onDone(res);
      } catch (err) {
        playSound('error');
        submitting = false;
        idempotencyKey = generateIdempotencyKey();
        draw();
        showToast(err instanceof Error ? err.message : 'Top-up failed', true);
      }
    });
  };

  draw();
}
