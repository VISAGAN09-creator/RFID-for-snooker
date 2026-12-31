import { apiGet, apiPost, DEMO_STATE } from '../data.js';
import { icon } from '../icons.js';
import { BRAND } from '../config.js';
import { escapeHtml, showToast } from '../utils.js';

export async function renderSettings(container) {
  const [settings, tables, tiers, bonuses] = await Promise.all([
    apiGet('admin.php?type=settings'),
    apiGet('tables.php'),
    apiGet('admin.php?type=tiers'),
    apiGet('admin.php?type=bonuses'),
  ]);
  DEMO_STATE.settings = settings;

  container.innerHTML = `
    <div class="page-head">
      <div>
        <h2>Settings</h2>
        <p class="page-sub">Pricing rules, Winner Stays fees, table setup and database health.</p>
      </div>
      <div class="page-actions">
        <button type="button" id="btn-save-settings" class="btn btn-primary">${icon('check', 15)} Save All Settings</button>
      </div>
    </div>

    <div class="grid-2" style="margin-bottom:var(--space-md);">
      <section class="panel">
        <h3 style="margin-bottom:var(--space-md);">Academy & Billing Rules</h3>
        <div class="field"><label for="set-club">Academy</label><input id="set-club" class="input" value="${escapeHtml(settings.club_name)}" disabled /></div>
        <div class="field"><label for="set-billing">Billing mode</label>
          <select id="set-billing" class="select" name="billing_mode">
            <option value="PER_MINUTE" ${settings.billing_mode === 'PER_MINUTE' ? 'selected' : ''}>Per minute</option>
            <option value="FIXED_SLOT" ${settings.billing_mode === 'FIXED_SLOT' ? 'selected' : ''}>Fixed slot</option>
          </select>
        </div>
        <div class="grid-2">
          ${numberField('Rate per minute (₹)', 'per_minute_rate', settings.per_minute_rate, '0.01')}
          ${numberField('Slot price (₹)', 'slot_price', settings.slot_price, '0.01')}
          ${numberField('Slot length (min)', 'slot_minutes', settings.slot_minutes, '1')}
          ${numberField('Minimum charge (min)', 'minimum_charge_minutes', settings.minimum_charge_minutes, '1')}
          ${numberField('Round up (min)', 'rounding_minutes', settings.rounding_minutes, '1')}
          ${numberField('Low balance alert (min)', 'low_balance_alert_minutes', settings.low_balance_alert_minutes, '1')}
        </div>
        <div class="field"><label for="set-footer">Receipt footer</label><input id="set-footer" class="input" name="receipt_footer" maxlength="255" value="${escapeHtml(settings.receipt_footer)}" /></div>
        <div class="field" style="margin-bottom:0;"><label for="set-theme">Default Theme</label>
          <select id="set-theme" class="select" name="theme">
            <option value="light" ${settings.theme === 'light' ? 'selected' : ''}>Light</option>
            <option value="dark" ${settings.theme === 'dark' ? 'selected' : ''}>Dark</option>
          </select>
        </div>
      </section>

      <section class="panel">
        <h3 style="margin-bottom:var(--space-md);">Winner Stays & System Status</h3>
        <div class="field"><label for="set-frame-rate">Frame fee (₹)</label><input id="set-frame-rate" class="input mono" name="frame_rate" type="number" min="0" step="0.01" value="${escapeHtml(settings.frame_rate)}" /></div>
        <div class="field"><label for="set-frame-payer">Who pays</label>
          <select id="set-frame-payer" class="select" name="frame_payer">
            <option value="LOSER_PAYS" ${settings.frame_payer === 'LOSER_PAYS' ? 'selected' : ''}>Loser pays</option>
            <option value="ALL_PLAYERS_PAY" ${settings.frame_payer === 'ALL_PLAYERS_PAY' ? 'selected' : ''}>Both players pay</option>
          </select>
        </div>
        <div class="panel-recessed" style="display:flex;justify-content:space-between;align-items:center;gap:var(--space-sm);margin-top:var(--space-md);">
          <div>
            <div class="readout-label">Database Connection</div>
            <div id="db-status" class="badge">Checking…</div>
          </div>
          <button type="button" id="btn-check-db" class="btn btn-sm">${icon('refresh', 14)} Check MySQL</button>
        </div>
      </section>
    </div>

    <section class="panel" style="margin-bottom:var(--space-md);">
      <h3 style="margin-bottom:var(--space-md);">Tables</h3>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Table Name</th><th>Type</th><th>Rate (₹ / min)</th><th>Current Status</th></tr></thead>
          <tbody>
            ${tables.map((table) => `
              <tr data-table-id="${escapeHtml(table.id)}">
                <td><input class="input table-name" maxlength="60" value="${escapeHtml(table.name)}" /></td>
                <td><select class="select table-type">
                  <option ${table.type === 'Full Snooker (12ft)' ? 'selected' : ''}>Full Snooker (12ft)</option>
                  <option ${table.type === 'Pool / 8-Ball' ? 'selected' : ''}>Pool / 8-Ball</option>
                  <option ${table.type === 'Winner Stays' ? 'selected' : ''}>Winner Stays</option>
                </select></td>
                <td><input class="input mono table-rate" type="number" min="0" step="0.01" value="${escapeHtml(table.rate_per_min)}" /></td>
                <td><span class="badge">${escapeHtml(table.status)}</span></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>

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
        <h3 style="margin-bottom:var(--space-sm);">Recharge Bonus Rules</h3>
        ${bonuses.map((bonus) => `<div class="receipt-row">
          <span>${escapeHtml(bonus.label)}</span>
          <span class="badge ${Number(bonus.active) ? 'badge-ok' : ''}">${Number(bonus.active) ? 'Active' : 'Off'}</span>
        </div>`).join('')}
      </section>
    </div>
  `;

  const checkDb = async () => {
    const status = container.querySelector('#db-status');
    status.textContent = 'Checking…';
    try {
      const health = await apiGet('admin.php?type=health');
      status.className = `badge ${health.database === 'connected' ? 'badge-ok' : ''}`;
      status.textContent = health.database === 'connected' ? 'Connected to MySQL' : 'PHP API running';
    } catch (error) {
      status.className = 'badge badge-bad';
      status.textContent = error instanceof Error ? error.message : 'Connection failed';
    }
  };
  container.querySelector('#btn-check-db').addEventListener('click', checkDb);
  void checkDb();

  container.querySelector('#btn-save-settings').addEventListener('click', async () => {
    const button = container.querySelector('#btn-save-settings');
    button.disabled = true;
    try {
      const patch = {};
      container.querySelectorAll('[name]').forEach((input) => {
        patch[input.name] = input.type === 'number' ? Number(input.value) : input.value;
      });
      patch.tables = Array.from(container.querySelectorAll('[data-table-id]'), (row) => ({
        id: row.dataset.tableId,
        name: row.querySelector('.table-name').value.trim(),
        type: row.querySelector('.table-type').value,
        rate_per_min: Number(row.querySelector('.table-rate').value),
      }));
      patch.tiers = Array.from(container.querySelectorAll('[data-tier-id]'), (row) => ({
        id: row.dataset.tierId,
        min_lifetime_spend: Number(row.querySelector('.tier-threshold').value),
        perks: row.querySelector('.tier-perks').value.trim(),
      }));
      await apiPost('admin.php?type=settings', patch);
      const nextTheme = patch.theme === 'dark';
      document.documentElement.classList.toggle('dark', nextTheme);
      localStorage.setItem(BRAND.themeStorageKey, nextTheme ? 'dark' : 'light');
      showToast('Settings saved. New rates apply to the next session.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not save settings', true);
    } finally {
      button.disabled = false;
    }
  });
}

function numberField(label, name, value, step) {
  return `<div class="field"><label>${label}</label><input class="input mono" name="${name}" type="number" min="0" step="${step}" value="${escapeHtml(value)}" /></div>`;
}
