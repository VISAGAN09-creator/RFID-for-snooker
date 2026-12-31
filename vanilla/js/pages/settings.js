import { apiGet, apiPost } from '../data.js';
import { icon } from '../icons.js';
import { escapeHtml, formatMoney, showToast } from '../utils.js';

export async function renderSettings(container) {
  const [tiers, bonuses] = await Promise.all([
    apiGet('admin.php?type=tiers'),
    apiGet('admin.php?type=bonuses'),
  ]);

  let bonusFormOpen = false;

  const draw = () => {
    container.innerHTML = `
      <div class="page-head">
        <div>
          <h2>Settings</h2>
          <p class="page-sub">Manage loyalty tiers and recharge bonus rules.</p>
        </div>
        <div class="page-actions">
          <button type="button" id="btn-save-tiers" class="btn btn-primary">${icon('check', 15)} Save Loyalty Tiers</button>
        </div>
      </div>

      <div class="grid-2">
        <section class="panel">
          <h3 style="margin-bottom:var(--space-sm);">Loyalty Tiers</h3>
          ${tiers.map((tier) => `<div class="grid-2 tier-row" data-tier-id="${escapeHtml(tier.id)}" style="align-items:end;border-bottom:var(--rule-hair) solid var(--color-rule);padding:var(--space-xs) 0;">
            <strong>${escapeHtml(tier.name)}</strong>
            <div class="field" style="margin:0;"><label>Lifetime spend (₹)</label><input class="input mono tier-threshold" type="number" min="0" step="1" value="${escapeHtml(tier.min_lifetime_spend)}" /></div>
            <div class="field" style="margin:0;grid-column:1 / -1;"><label>Perks</label><input class="input tier-perks" maxlength="1000" value="${escapeHtml(tier.perks)}" /></div>
          </div>`).join('')}
        </section>

        <section class="panel">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:var(--space-xs);margin-bottom:var(--space-sm);flex-wrap:wrap;">
            <h3 style="margin:0;">Recharge Bonus Rules</h3>
            <button type="button" id="btn-toggle-bonus-form" class="btn btn-primary btn-sm">
              ${bonusFormOpen ? 'Cancel' : `${icon('plus', 14)} Add Bonus Rule`}
            </button>
          </div>

          ${bonusFormOpen ? `
            <div class="panel-recessed" style="margin-bottom:var(--space-md);">
              <div class="grid-2" style="margin-bottom:var(--space-xs);">
                <div class="field" style="margin:0;">
                  <label for="new-bonus-recharge">Customer Pays (₹)</label>
                  <input id="new-bonus-recharge" type="number" min="1" step="1" class="input mono" placeholder="e.g. 2000" />
                </div>
                <div class="field" style="margin:0;">
                  <label for="new-bonus-points">Bonus Points / Credits (₹)</label>
                  <input id="new-bonus-points" type="number" min="1" step="1" class="input mono" placeholder="e.g. 250" />
                </div>
              </div>
              <div style="display:flex;justify-content:flex-end;">
                <button type="button" id="btn-add-bonus-rule" class="btn btn-primary btn-sm">${icon('check', 14)} Save Bonus Rule</button>
              </div>
            </div>
          ` : ''}

          ${bonuses.length ? bonuses.map((bonus) => `
            <div class="receipt-row" style="align-items:center;gap:var(--space-xs);">
              <div>
                <div>${escapeHtml(bonus.label)}</div>
                <div class="mono" style="font-size:var(--text-xs);color:var(--color-muted);">
                  Pay ${formatMoney(bonus.min_recharge)} → +${formatMoney(bonus.bonus_amount)} bonus
                </div>
              </div>
              <div style="display:flex;gap:var(--space-xs);align-items:center;">
                <button type="button" class="btn btn-sm toggle-bonus-rule" data-id="${bonus.id}">
                  <span class="badge ${Number(bonus.active) ? 'badge-ok' : ''}">${Number(bonus.active) ? 'Active' : 'Off'}</span>
                </button>
                <button type="button" class="btn btn-danger btn-sm delete-bonus-rule" data-id="${bonus.id}" aria-label="Delete rule">${icon('trash', 13)}</button>
              </div>
            </div>
          `).join('') : `<p style="font-size:var(--text-sm);color:var(--color-muted);">No recharge bonus rules configured.</p>`}
        </section>
      </div>
    `;

    container.querySelector('#btn-toggle-bonus-form').addEventListener('click', () => {
      bonusFormOpen = !bonusFormOpen;
      draw();
    });

    container.querySelector('#btn-add-bonus-rule')?.addEventListener('click', async () => {
      const minRecharge = Number(container.querySelector('#new-bonus-recharge').value);
      const bonusAmount = Number(container.querySelector('#new-bonus-points').value);
      if (!Number.isFinite(minRecharge) || minRecharge <= 0 || !Number.isFinite(bonusAmount) || bonusAmount <= 0) {
        showToast('Enter valid amounts greater than zero for both customer pay and bonus.', true);
        return;
      }
      try {
        await apiPost('admin.php?type=bonuses', {
          action: 'add',
          min_recharge: minRecharge,
          bonus_amount: bonusAmount,
        });
        showToast(`Added bonus rule: Pay ${formatMoney(minRecharge)}, get ${formatMoney(bonusAmount)} bonus`);
        void renderSettings(container);
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Could not add bonus rule', true);
      }
    });

    container.querySelectorAll('.toggle-bonus-rule').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await apiPost('admin.php?type=bonuses', { action: 'toggle', id: Number(btn.dataset.id) });
          void renderSettings(container);
        } catch (error) {
          showToast(error instanceof Error ? error.message : 'Could not update bonus rule', true);
        }
      });
    });

    container.querySelectorAll('.delete-bonus-rule').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await apiPost('admin.php?type=bonuses', { action: 'delete', id: Number(btn.dataset.id) });
          showToast('Deleted bonus rule');
          void renderSettings(container);
        } catch (error) {
          showToast(error instanceof Error ? error.message : 'Could not delete bonus rule', true);
        }
      });
    });

    container.querySelector('#btn-save-tiers').addEventListener('click', async () => {
      const button = container.querySelector('#btn-save-tiers');
      button.disabled = true;
      try {
        const updatedTiers = Array.from(container.querySelectorAll('[data-tier-id]'), (row) => ({
          id: row.dataset.tierId,
          min_lifetime_spend: Number(row.querySelector('.tier-threshold').value),
          perks: row.querySelector('.tier-perks').value.trim(),
        }));
        await apiPost('admin.php?type=tiers', { tiers: updatedTiers });
        showToast('Loyalty tiers saved.');
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Could not save loyalty tiers', true);
      } finally {
        button.disabled = false;
      }
    });
  };

  draw();
}
