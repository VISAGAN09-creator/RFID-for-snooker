import { apiGet } from '../data.js';
import { icon } from '../icons.js';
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

  const heatLevel = (val) => {
    if (!val) return '';
    const ratio = val / maxPeak;
    if (ratio >= 0.75) return 'heatmap-cell--4';
    if (ratio >= 0.5) return 'heatmap-cell--3';
    if (ratio >= 0.25) return 'heatmap-cell--2';
    return 'heatmap-cell--1';
  };

  container.innerHTML = `
    <div class="page-head">
      <div>
        <h2>Analytics & Daily Close</h2>
        <p class="page-sub">Database-backed session revenue, payment mix, peak hours and table utilization.</p>
      </div>
      <div class="page-actions">
        <select id="analytics-range" class="select" style="width:auto;" aria-label="Analytics date range">
          ${[7, 30, 60].map((days) => `<option value="${days}" ${days === selectedDays ? 'selected' : ''}>${days} days</option>`).join('')}
        </select>
        <button type="button" id="btn-export-analytics" class="btn btn-sm">${icon('download', 14)} Export CSV</button>
      </div>
    </div>

    <div class="kpi-strip kpi-strip--5">
      <div class="kpi-cell"><span class="kpi-label">${selectedDays}-Day Session Revenue</span><strong class="kpi-value mono">${formatMoney(summary.revenue)}</strong></div>
      <div class="kpi-cell"><span class="kpi-label">Average Session</span><strong class="kpi-value mono">${Math.round(Number(summary.average_minutes) || 0)} min</strong></div>
      <div class="kpi-cell"><span class="kpi-label">New / Returning</span><strong class="kpi-value mono">${Number(report.new_customers) || 0} / ${Number(report.returning_customers) || 0}</strong></div>
      <div class="kpi-cell"><span class="kpi-label">Wallet Liability</span><strong class="kpi-value mono">${formatMoney(report.wallet_liability)}</strong></div>
      <div class="kpi-cell"><span class="kpi-label">Table Utilization</span><strong class="kpi-value mono">${Number(report.table_utilization || 0)}%</strong></div>
    </div>

    <div class="grid-2" style="margin-bottom:var(--space-md);">
      <section class="panel">
        <h3 style="margin-bottom:var(--space-md);">Session Revenue by Day</h3>
        ${daily.length ? `
          <div class="chart-bars">
            ${daily.map((day) => {
              const value = Number(day.revenue) || 0;
              const date = new Date(`${day.day}T12:00:00`);
              return `<div class="chart-bar-col">
                <span class="mono" style="font-size:var(--text-xs);color:var(--color-muted);">${formatMoney(value)}</span>
                <div class="chart-bar-fill" title="${escapeHtml(day.day)}" style="height:${Math.max(4, Math.round((value / max) * 125))}px;"></div>
                <span style="font-size:var(--text-xs);font-weight:600;">${escapeHtml(date.toLocaleDateString(undefined, { weekday: 'short' }))}</span>
              </div>`;
            }).join('')}
          </div>
        ` : '<p style="color:var(--color-muted);font-size:var(--text-sm);">No wallet transactions in this period.</p>'}
      </section>

      <section class="panel">
        <h3 style="margin-bottom:var(--space-md);">Today's Top-up Payment Mix</h3>
        <div style="display:flex;align-items:center;gap:var(--space-lg);flex-wrap:wrap;">
          <svg viewBox="0 0 120 120" style="width:140px;height:140px;" role="img" aria-label="${upiPercent}% UPI top-ups">
            <circle cx="60" cy="60" r="46" fill="none" stroke="var(--color-paper-3)" stroke-width="16"/>
            <circle cx="60" cy="60" r="46" fill="none" stroke="var(--color-accent)" stroke-width="16"
              stroke-dasharray="${289 * upiPercent / 100} 289" transform="rotate(-90 60 60)"/>
            <text x="60" y="64" text-anchor="middle" fill="var(--color-ink)" font-size="16" font-weight="700" font-family="var(--font-outlier)">${upiPercent}%</text>
          </svg>
          <div style="display:flex;flex-direction:column;gap:var(--space-xs);flex:1;min-width:160px;">
            <div class="receipt-row"><span>UPI</span><strong class="mono">${formatMoney(upi)}</strong></div>
            <div class="receipt-row"><span>Cash</span><strong class="mono">${formatMoney(cash)}</strong></div>
          </div>
        </div>
      </section>
    </div>

    <section class="panel" style="margin-bottom:var(--space-md);">
      <h3 style="margin-bottom:var(--space-sm);">Peak Hours Heatmap</h3>
      <div style="overflow-x:auto;">
        <div style="min-width:620px;">
          <div class="heatmap-grid" style="margin-bottom:var(--space-2xs);">
            <span></span>
            ${Array.from({ length: 24 }, (_, hour) => `<span class="mono" style="font-size:var(--text-xs);text-align:center;color:var(--color-muted);">${String(hour).padStart(2, '0')}</span>`).join('')}
          </div>
          ${peak.map((hours, day) => `
            <div class="heatmap-grid">
              <span style="font-size:var(--text-xs);color:var(--color-muted);">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][day]}</span>
              ${hours.map((value, hour) => `<span class="heatmap-cell ${heatLevel(value)}" title="${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][day]} ${String(hour).padStart(2, '0')}:00 · ${formatMoney(value)}"></span>`).join('')}
            </div>
          `).join('')}
        </div>
      </div>
    </section>

    <div class="grid-2">
      <section class="panel">
        <h3 style="margin-bottom:var(--space-sm);">Top-ups vs Wallet Usage (${selectedDays} days)</h3>
        <div class="grid-2">
          <div class="panel-recessed"><span class="kpi-label">Top-ups In</span><div class="kpi-value mono">${formatMoney(wallet.topups)}</div></div>
          <div class="panel-recessed"><span class="kpi-label">Usage Out</span><div class="kpi-value mono">${formatMoney(wallet.usage)}</div></div>
        </div>
      </section>

      <section class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:var(--space-xs);margin-bottom:var(--space-sm);">
          <div>
            <h3>Daily Close</h3>
            <p style="font-size:var(--text-xs);color:var(--color-muted);">Cash and UPI across wallet top-ups and canteen sales.</p>
          </div>
          <button type="button" id="btn-export-close" class="btn btn-sm">${icon('download', 14)} Export Close CSV</button>
        </div>
        <div class="grid-2">
          <div class="receipt-row"><span>Cash collected</span><strong class="mono">${formatMoney(close.cash)}</strong></div>
          <div class="receipt-row"><span>UPI collected</span><strong class="mono">${formatMoney(close.upi)}</strong></div>
          <div class="receipt-row"><span>Wallet usage</span><strong class="mono">${formatMoney(close.usage)}</strong></div>
          <div class="receipt-row"><span>Bonus credit</span><strong class="mono">${formatMoney(close.bonus)}</strong></div>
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
