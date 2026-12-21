import { apiGet } from '../data.js';
import { escapeHtml, exportCsv, formatMoney } from '../utils.js';

export async function renderAnalytics(container, selectedDays = 7) {
  const report = await apiGet(`admin.php?type=analytics&days=${selectedDays}`);
  const daily = report.revenue_by_day || [];
  const max = Math.max(1, ...daily.map((day) => Number(day.revenue) || 0));
  const summary = report.session_summary || {};
  const wallet = report.wallet_summary || {};
  const close = report.daily_close || {};
  const peak = Array.from({ length: 7 }, () => Array(24).fill(0));
  (report.peak_hours || []).forEach((item) => {
    const day = Number(item.day_of_week);
    const hour = Number(item.hour);
    if (Number.isInteger(day) && day >= 0 && day < 7 && Number.isInteger(hour) && hour >= 0 && hour < 24) {
      peak[day][hour] = Number(item.revenue) || 0;
    }
  });
  const maxPeak = Math.max(1, ...peak.flat());
  const upi = Number(report.payments?.upi || 0);
  const cash = Number(report.payments?.cash || 0);
  const paymentTotal = upi + cash;
  const upiPercent = paymentTotal ? Math.round((upi / paymentTotal) * 100) : 0;

  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px;margin-bottom:20px;flex-wrap:wrap;">
      <div>
        <h2 style="font-size:24px;font-weight:700;">Analytics & Daily Close</h2>
        <div style="font-size:13px;color:var(--color-muted);">Database-backed wallet activity, payment mix and table utilization.</div>
      </div>
      <div style="display:flex;gap:8px;">
        <select id="analytics-range" class="select" aria-label="Analytics date range">
          ${[7, 30, 60].map((days) => `<option value="${days}" ${days === selectedDays ? 'selected' : ''}>${days} days</option>`).join('')}
        </select>
        <button id="btn-export-analytics" class="btn btn-sm">Export CSV</button>
      </div>
    </div>
    <div class="grid-4" style="margin-bottom:20px;">
      <div class="card kpi-card"><span class="kpi-label">${selectedDays}-Day Session Revenue</span><strong class="kpi-value mono">${formatMoney(summary.revenue)}</strong></div>
      <div class="card kpi-card"><span class="kpi-label">Average Session</span><strong class="kpi-value mono">${Math.round(Number(summary.average_minutes) || 0)} min</strong></div>
      <div class="card kpi-card"><span class="kpi-label">New / Returning Customers</span><strong class="kpi-value mono">${Number(report.new_customers) || 0} / ${Number(report.returning_customers) || 0}</strong></div>
      <div class="card kpi-card"><span class="kpi-label">Wallet Liability</span><strong class="kpi-value mono">${formatMoney(report.wallet_liability)}</strong></div>
      <div class="card kpi-card"><span class="kpi-label">Table Utilization</span><strong class="kpi-value mono">${Number(report.table_utilization || 0)}%</strong></div>
    </div>
    <div class="grid-2">
      <section class="card">
        <h3 style="margin-bottom:16px;">Session revenue by day</h3>
        ${daily.length ? `
          <div style="display:flex;align-items:flex-end;gap:10px;height:210px;padding-top:16px;">
            ${daily.map((day) => {
              const value = Number(day.revenue) || 0;
              const date = new Date(`${day.day}T12:00:00`);
              return `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:6px;height:100%;justify-content:flex-end;min-width:24px;">
                <span class="mono" style="font-size:10px;color:var(--color-muted);">${formatMoney(value)}</span>
                <div title="${escapeHtml(day.day)}" style="width:100%;background:var(--color-accent);border-radius:8px 8px 4px 4px;height:${Math.max(3, Math.round((value / max) * 125))}px;"></div>
                <span style="font-size:11px;font-weight:600;">${escapeHtml(date.toLocaleDateString(undefined, { weekday: 'short' }))}</span>
              </div>`;
            }).join('')}
          </div>
        ` : '<p style="color:var(--color-muted);">No wallet transactions in this period.</p>'}
      </section>
      <section class="card">
        <h3 style="margin-bottom:16px;">Today’s top-up payment mix</h3>
        <div style="display:flex;align-items:center;gap:24px;flex-wrap:wrap;">
          <svg viewBox="0 0 120 120" style="width:140px;height:140px;" role="img" aria-label="${upiPercent}% UPI top-ups">
            <circle cx="60" cy="60" r="46" fill="none" stroke="var(--color-paper-2)" stroke-width="16"/>
            <circle cx="60" cy="60" r="46" fill="none" stroke="var(--color-accent)" stroke-width="16"
              stroke-dasharray="${289 * upiPercent / 100} 289" transform="rotate(-90 60 60)"/>
            <text x="60" y="64" text-anchor="middle" fill="var(--color-ink)" font-size="16" font-weight="700" font-family="var(--font-mono)">${upiPercent}%</text>
          </svg>
          <div style="display:flex;flex-direction:column;gap:10px;flex:1;min-width:160px;">
            <div style="display:flex;justify-content:space-between;gap:12px;"><span>UPI</span><strong class="mono">${formatMoney(upi)}</strong></div>
            <div style="display:flex;justify-content:space-between;gap:12px;"><span>Cash</span><strong class="mono">${formatMoney(cash)}</strong></div>
          </div>
        </div>
      </section>
    </div>
    <section class="card" style="margin-top:16px;">
      <h3 style="margin-bottom:12px;">Peak hours heatmap</h3>
      <div style="overflow-x:auto;">
        <div style="min-width:620px;">
          <div style="display:grid;grid-template-columns:70px repeat(24,minmax(18px,1fr));gap:3px;margin-bottom:4px;">
            <span></span>
            ${Array.from({ length: 24 }, (_, hour) => `<span style="font-size:9px;text-align:center;color:var(--color-muted);">${String(hour).padStart(2, '0')}</span>`).join('')}
          </div>
          ${peak.map((hours, day) => `
            <div style="display:grid;grid-template-columns:70px repeat(24,minmax(18px,1fr));gap:3px;margin-bottom:3px;">
              <span style="font-size:11px;color:var(--color-muted);">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][day]}</span>
              ${hours.map((value, hour) => `<span title="${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][day]} ${String(hour).padStart(2, '0')}:00 · ${formatMoney(value)}" style="height:16px;border-radius:3px;background:rgba(234,179,8,${value ? 0.15 + 0.85 * value / maxPeak : 0.04});"></span>`).join('')}
            </div>
          `).join('')}
        </div>
      </div>
    </section>
    <div class="grid-2" style="margin-top:16px;">
      <section class="card">
        <h3 style="margin-bottom:12px;">Top-ups vs wallet usage · ${selectedDays} days</h3>
        <div class="grid-2">
          <div class="kpi-card"><span class="kpi-label">Top-ups in</span><strong class="kpi-value mono">${formatMoney(wallet.topups)}</strong></div>
          <div class="kpi-card"><span class="kpi-label">Usage out</span><strong class="kpi-value mono">${formatMoney(wallet.usage)}</strong></div>
        </div>
      </section>
      <section class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;">
          <div>
            <h3>Daily close</h3>
            <p style="font-size:12px;color:var(--color-muted);">Cash and UPI across wallet top-ups and canteen sales.</p>
          </div>
          <button id="btn-export-close" class="btn btn-sm">Export close CSV</button>
        </div>
        <div class="grid-2">
          <div><span class="kpi-label">Cash collected</span><strong class="mono">${formatMoney(close.cash)}</strong></div>
          <div><span class="kpi-label">UPI collected</span><strong class="mono">${formatMoney(close.upi)}</strong></div>
          <div><span class="kpi-label">Wallet usage</span><strong class="mono">${formatMoney(close.usage)}</strong></div>
          <div><span class="kpi-label">Bonus credit</span><strong class="mono">${formatMoney(close.bonus)}</strong></div>
        </div>
      </section>
    </div>
  `;

  container.querySelector('#analytics-range').addEventListener('change', (event) => {
    void renderAnalytics(container, Number(event.target.value));
  });
  container.querySelector('#btn-export-analytics').addEventListener('click', () => {
    exportCsv(`bs-academy-${selectedDays}-day-analytics.csv`, daily);
  });
  container.querySelector('#btn-export-close').addEventListener('click', () => {
    const date = new Date();
    const dateLabel = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    exportCsv(`bs-academy-daily-close-${dateLabel}.csv`, [
      { metric: 'cash_collected', amount: Number(close.cash) || 0 },
      { metric: 'upi_collected', amount: Number(close.upi) || 0 },
      { metric: 'usage_debited', amount: Number(close.usage) || 0 },
      { metric: 'bonus_credit', amount: Number(close.bonus) || 0 },
    ]);
  });
}
