import { apiGet, apiPost } from '../data.js';
import { escapeHtml, showToast } from '../utils.js';

export async function renderSettings(container) {
  const [settings, tables, tiers, bonuses] = await Promise.all([
    apiGet('admin.php?type=settings'),
    apiGet('tables.php'),
    apiGet('admin.php?type=tiers'),
    apiGet('admin.php?type=bonuses'),
  ]);
  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;gap:12px;">
      <div>
        <h2 style="font-size:24px;font-weight:700;">Settings</h2>
        <div style="font-size:13px;color:var(--color-muted);">Pricing, Winner Stays rules, tables and database status.</div>
      </div>
      <button id="btn-save-settings" class="btn btn-primary">Save all settings</button>
    </div>
    <div class="grid-2">
      <section class="card">
        <h3 style="margin-bottom:14px;">Academy & billing</h3>
        <div class="field"><label>Academy</label><input class="input" value="${escapeHtml(settings.club_name)}" disabled /></div>
        <div class="field"><label>Billing mode</label>
          <select class="select" name="billing_mode">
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
        <div class="field"><label>Receipt footer</label><input class="input" name="receipt_footer" maxlength="255" value="${escapeHtml(settings.receipt_footer)}" /></div>
        <div class="field"><label>Theme</label>
          <select class="select" name="theme">
            <option value="light" ${settings.theme === 'light' ? 'selected' : ''}>Light</option>
            <option value="dark" ${settings.theme === 'dark' ? 'selected' : ''}>Dark</option>
          </select>
        </div>
      </section>
      <section class="card">
        <h3 style="margin-bottom:14px;">Winner Stays rules</h3>
        <div class="field"><label>Frame fee (₹)</label><input class="input mono" name="frame_rate" type="number" min="0" step="0.01" value="${escapeHtml(settings.frame_rate)}" /></div>
        <div class="field"><label>Who pays</label>
          <select class="select" name="frame_payer">
            <option value="LOSER_PAYS" ${settings.frame_payer === 'LOSER_PAYS' ? 'selected' : ''}>Loser pays</option>
            <option value="ALL_PLAYERS_PAY" ${settings.frame_payer === 'ALL_PLAYERS_PAY' ? 'selected' : ''}>Both players pay</option>
          </select>
        </div>
        <div class="field"><label>Database status</label><div id="db-status" class="badge">Checking…</div></div>
        <button id="btn-check-db" class="btn btn-sm">Check MySQL connection</button>
      </section>
    </div>
    <section class="card" style="margin-top:16px;">
      <h3 style="margin-bottom:14px;">Tables</h3>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Table name</th><th>Type</th><th>Rate (₹ / min)</th><th>Current status</th></tr></thead>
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
    <div class="grid-2" style="margin-top:16px;">
      <section class="card">
        <h3 style="margin-bottom:12px;">Loyalty tiers</h3>
        ${tiers.map((tier) => `<div class="grid-2 tier-row" data-tier-id="${escapeHtml(tier.id)}" style="align-items:end;border-bottom:1px solid var(--color-rule);padding:8px 0;">
          <strong>${escapeHtml(tier.name)}</strong>
          <div class="field" style="margin:0;"><label>Lifetime spend (₹)</label><input class="input tier-threshold" type="number" min="0" step="1" value="${escapeHtml(tier.min_lifetime_spend)}" /></div>
          <div class="field" style="margin:0;grid-column:1 / -1;"><label>Perks</label><input class="input tier-perks" maxlength="1000" value="${escapeHtml(tier.perks)}" /></div>
        </div>`).join('')}
      </section>
      <section class="card">
        <h3 style="margin-bottom:12px;">Recharge bonus rules</h3>
        ${bonuses.map((bonus) => `<div style="display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--color-rule);">
          <span>${escapeHtml(bonus.label)}</span>
          <span class="badge ${Number(bonus.active) ? 'badge-ok' : ''}">${Number(bonus.active) ? 'Active' : 'Off'}</span>
        </div>`).join('')}
      </section>
    </div>
  `;

  const form = container;
  const checkDb = async () => {
    const status = container.querySelector('#db-status');
    status.textContent = 'Checking…';
    try {
      const health = await apiGet('admin.php?type=health');
      status.textContent = health.database === 'connected' ? 'Connected to MySQL' : 'PHP API is running';
    } catch (error) {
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
      form.querySelectorAll('[name]').forEach((input) => {
        patch[input.name] = input.type === 'number' ? Number(input.value) : input.value;
      });
      patch.tables = Array.from(form.querySelectorAll('[data-table-id]'), (row) => ({
        id: row.dataset.tableId,
        name: row.querySelector('.table-name').value.trim(),
        type: row.querySelector('.table-type').value,
        rate_per_min: Number(row.querySelector('.table-rate').value),
      }));
      patch.tiers = Array.from(form.querySelectorAll('[data-tier-id]'), (row) => ({
        id: row.dataset.tierId,
        min_lifetime_spend: Number(row.querySelector('.tier-threshold').value),
        perks: row.querySelector('.tier-perks').value.trim(),
      }));
      await apiPost('admin.php?type=settings', patch);
      const nextTheme = patch.theme === 'dark';
      document.documentElement.classList.toggle('dark', nextTheme);
      localStorage.setItem('best-snooker-academy-theme-v2', nextTheme ? 'dark' : 'light');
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
