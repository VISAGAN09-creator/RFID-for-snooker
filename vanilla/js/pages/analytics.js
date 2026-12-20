import { formatMoney } from '../utils.js';

export function renderAnalytics(container) {
  const daily = [
    { day: 'Mon', rev: 3200 },
    { day: 'Tue', rev: 4100 },
    { day: 'Wed', rev: 3800 },
    { day: 'Thu', rev: 5200 },
    { day: 'Fri', rev: 6400 },
    { day: 'Sat', rev: 8100 },
    { day: 'Sun', rev: 7600 },
  ];
  const max = Math.max(...daily.map((d) => d.rev));
  const total = daily.reduce((a, b) => a + b.rev, 0);

  container.innerHTML = `
    <div style="margin-bottom:20px;">
      <h2 style="font-size:24px;font-weight:700;">Analytics & Daily Close</h2>
      <div style="font-size:13px;color:var(--color-muted);">7-day revenue, wallet liability & table utilization</div>
    </div>

    <div class="grid-3" style="margin-bottom:20px;">
      <div class="card kpi-card">
        <span class="kpi-label">7-Day Revenue</span>
        <div style="display:flex;align-items:baseline;justify-content:space-between;">
          <span class="kpi-value mono">${formatMoney(total)}</span>
          <span class="badge badge-ok">↗ +18%</span>
        </div>
      </div>
      <div class="card kpi-card">
        <span class="kpi-label">Wallet Liability</span>
        <div style="display:flex;align-items:baseline;justify-content:space-between;">
          <span class="kpi-value mono">${formatMoney(3230)}</span>
          <span class="badge">Active Wallets</span>
        </div>
      </div>
      <div class="card kpi-card">
        <span class="kpi-label">Table Utilization</span>
        <div style="display:flex;align-items:baseline;justify-content:space-between;">
          <span class="kpi-value mono">68%</span>
          <span class="badge badge-accent">Peak 7–10 PM</span>
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <h3 style="margin-bottom:16px;">Revenue by Day</h3>
        <div style="display:flex;align-items:flex-end;gap:14px;height:190px;padding-top:16px;">
          ${daily.map((d) => `
            <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:6px;height:100%;justify-content:flex-end;">
              <span class="mono" style="font-size:11px;color:var(--color-muted);">${formatMoney(d.rev)}</span>
              <div style="width:100%;background:var(--color-accent);border-radius:8px 8px 4px 4px;height:${Math.round((d.rev / max) * 125)}px;"></div>
              <span style="font-size:12px;font-weight:600;">${d.day}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="card">
        <h3 style="margin-bottom:16px;">Payment Mix (Today)</h3>
        <div style="display:flex;align-items:center;gap:24px;flex-wrap:wrap;">
          <svg viewBox="0 0 120 120" style="width:140px;height:140px;">
            <circle cx="60" cy="60" r="46" fill="none" stroke="var(--color-paper-2)" stroke-width="16"/>
            <circle cx="60" cy="60" r="46" fill="none" stroke="var(--color-accent)" stroke-width="16"
              stroke-dasharray="195 289" stroke-dashoffset="0" transform="rotate(-90 60 60)"/>
            <text x="60" y="64" text-anchor="middle" fill="var(--color-ink)" font-size="16" font-weight="700" font-family="var(--font-mono)">68%</text>
          </svg>
          <div style="display:flex;flex-direction:column;gap:10px;flex:1;">
            <div style="display:flex;justify-content:space-between;">
              <span>● UPI Top-ups</span>
              <strong class="mono">${formatMoney(3280)}</strong>
            </div>
            <div style="display:flex;justify-content:space-between;">
              <span>○ Cash Top-ups</span>
              <strong class="mono">${formatMoney(1540)}</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}
