import { BRAND } from './config.js';
import { initScanListener } from './scanListener.js';
import { openSimulateTapModal, showTapOverlay } from './tapModal.js';
import { renderLiveFloor } from './pages/liveFloor.js';
import { renderCounter } from './pages/counter.js';
import { renderCustomers } from './pages/customers.js';
import { renderCards } from './pages/cards.js';
import { renderLedger } from './pages/ledger.js';
import { renderSessions } from './pages/sessions.js';
import { renderWinnerStays } from './pages/winnerStays.js';
import { renderBookings } from './pages/bookings.js';
import { renderCanteen } from './pages/canteen.js';
import { renderAnalytics } from './pages/analytics.js';
import { renderStaff } from './pages/staff.js';
import { renderAudit } from './pages/audit.js';
import { renderSettings } from './pages/settings.js';
import { renderCustomerProfile } from './pages/customerProfile.js';
import { apiGet, apiPost } from './data.js';
import { escapeHtml, showToast } from './utils.js';

const ROUTES = [
  { id: 'live', label: 'Live Floor', group: 'Floor', render: renderLiveFloor },
  { id: 'counter', label: 'Counter', group: 'Floor', render: renderCounter },
  { id: 'winner-stays', label: 'Winner Stays', group: 'Floor', render: renderWinnerStays },
  { id: 'bookings', label: 'Bookings', group: 'Floor', render: renderBookings },
  { id: 'customers', label: 'Customers (CRM)', group: 'Members', render: renderCustomers },
  { id: 'cards', label: 'RFID Cards', group: 'Members', render: renderCards },
  { id: 'ledger', label: 'Wallet & Ledger', group: 'Finance', render: renderLedger },
  { id: 'sessions', label: 'Sessions', group: 'Finance', render: renderSessions },
  { id: 'canteen', label: 'Canteen', group: 'Finance', render: renderCanteen },
  { id: 'analytics', label: 'Analytics', group: 'Admin', render: renderAnalytics },
  { id: 'staff', label: 'Staff & Roles', group: 'Admin', render: renderStaff },
  { id: 'audit', label: 'Audit Log', group: 'Admin', render: renderAudit },
  { id: 'settings', label: 'Settings', group: 'Admin', render: renderSettings },
];

function applyTheme(dark) {
  document.documentElement.classList.toggle('dark', dark);
  localStorage.setItem(BRAND.themeStorageKey, dark ? 'dark' : 'light');
}

function getCurrentRoute() {
  const hash = (location.hash || '#/live').replace(/^#\/?/, '');
  if (hash.startsWith('customer/')) {
    return { id: 'customers', label: 'Customer Profile', render: renderCustomerProfile };
  }
  return ROUTES.find((r) => r.id === hash) || ROUTES[0];
}

function renderSidebar(activeId) {
  const sidebar = document.getElementById('sidebar');
  sidebar.innerHTML = `
    <div class="sidebar-brand">
      <img src="assets/logo.jpg?v=2" alt="${BRAND.fullName}" style="width:40px;height:40px;border-radius:10px;object-fit:cover;border:1px solid var(--color-rule);" />
      <div>
        <div class="brand-title">${BRAND.shortName}</div>
      </div>
    </div>
    <div style="flex:1;overflow-y:auto;">
      ${ROUTES.map((r) => `
        <a href="#/${r.id}" class="nav-item ${r.id === activeId ? 'active' : ''}">${r.label}</a>
      `).join('')}
    </div>
    <div style="border-top:1px solid var(--color-rule);padding-top:12px;margin-top:8px;display:flex;align-items:center;justify-content:space-between;gap:8px;">
      <div style="display:flex;align-items:center;gap:8px;">
        <div style="width:28px;height:28px;border-radius:999px;background:var(--color-paper-2);border:1px solid var(--color-rule);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;">RS</div>
        <div>
          <div style="font-size:12px;font-weight:600;line-height:1.2;">Ravi (Staff)</div>
          <div style="font-size:11px;color:var(--color-muted);">Shift active</div>
        </div>
      </div>
    </div>
  `;
}

function openCommandPalette() {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.innerHTML = `
    <div class="modal-backdrop" id="cmd-backdrop">
      <div class="modal-box" style="max-width:440px;">
        <div class="modal-header">
          <h3>Jump to...</h3>
          <button class="btn btn-sm" id="cmd-close">✕</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;">
          ${ROUTES.map((r) => `<a href="#/${r.id}" class="btn" style="justify-content:flex-start;" data-cmd-link>${r.label}</a>`).join('')}
        </div>
      </div>
    </div>
  `;
  const close = () => { root.innerHTML = ''; };
  document.getElementById('cmd-close').addEventListener('click', close);
  document.getElementById('cmd-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'cmd-backdrop') close();
  });
  root.querySelectorAll('[data-cmd-link]').forEach((a) => a.addEventListener('click', close));
}

function renderTopbar(route) {
  const topbar = document.getElementById('topbar');
  const isDark = document.documentElement.classList.contains('dark');
  topbar.innerHTML = `
    <div class="topbar-left">
      <span class="topbar-title" style="font-size:15px;font-weight:700;">${BRAND.fullName}</span>
    </div>
    <div class="topbar-actions">
      <button id="btn-cmd-k" class="btn btn-sm" style="color:var(--color-muted);">Jump to... <span class="badge" style="font-size:10px;">⌘K</span></button>
      <button id="btn-sim-tap" class="btn btn-sm" style="color:#6b6b00;border-color:transparent;font-weight:600;">Simulate Tap <span class="badge" style="font-size:10px;">F9</span></button>
      <button id="btn-theme-toggle" class="btn btn-sm">${isDark ? '☀' : '☾'}</button>
    </div>
  `;
  document.getElementById('btn-cmd-k').addEventListener('click', openCommandPalette);
  document.getElementById('btn-sim-tap').addEventListener('click', openSimulateTapModal);
  document.getElementById('btn-theme-toggle').addEventListener('click', () => {
    applyTheme(!document.documentElement.classList.contains('dark'));
    renderTopbar(route);
  });
}

async function renderApp() {
  const route = getCurrentRoute();
  renderSidebar(route.id);
  renderTopbar(route);
  const content = document.getElementById('page-content');
  content.style.animation = 'none';
  void content.offsetHeight;
  content.style.animation = '';
  try {
    await route.render(content);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The requested page could not be loaded.';
    console.error(`Unable to render ${route.label}:`, error);
    content.innerHTML = `
      <div class="card" role="alert">
        <h2>Unable to load ${escapeHtml(route.label)}</h2>
        <p style="margin:8px 0 16px;color:var(--color-muted);">${escapeHtml(message)}</p>
        <button class="btn btn-primary" id="btn-retry-page">Try again</button>
      </div>
    `;
    content.querySelector('#btn-retry-page').addEventListener('click', () => { void renderApp(); });
    showToast(message, true);
  }
}

// Init
applyTheme(localStorage.getItem(BRAND.themeStorageKey) === 'dark');
document.addEventListener('click', (event) => {
  const link = event.target instanceof Element ? event.target.closest('a[href^="#/"]') : null;
  if (!link) return;
  event.preventDefault();
  const hash = link.getAttribute('href');
  if (hash) location.hash = hash;
});
window.addEventListener('hashchange', renderApp);
window.addEventListener('keydown', (e) => {
  if (e.key === 'F9') {
    e.preventDefault();
    openSimulateTapModal();
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    openCommandPalette();
  }
});
async function ensureAuthenticated() {
  try {
    const auth = await apiGet('auth.php');
    if (auth.authenticated) return auth.user;

    return await new Promise((resolve) => {
      const root = document.getElementById('modal-root');
      const staff = auth.staff || [];
      root.innerHTML = `
        <div class="modal-backdrop">
          <div class="modal-box" style="max-width:380px;">
            <h3 style="margin-bottom:4px;">Staff Login</h3>
            <p style="font-size:13px;color:var(--color-muted);margin-bottom:14px;">Select your profile and enter the club PIN (default: 1234).</p>
            <div class="field" style="margin-bottom:12px;">
              <label>Staff Member</label>
              <select id="login-staff" class="select">
                ${staff.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)} (${escapeHtml(s.role)})</option>`).join('')}
              </select>
            </div>
            <div class="field" style="margin-bottom:16px;">
              <label>PIN</label>
              <input id="login-pin" type="password" class="input mono" placeholder="Enter PIN" autocomplete="current-password" />
            </div>
            <button id="btn-login-submit" class="btn btn-primary" style="width:100%;">Sign In</button>
          </div>
        </div>
      `;
      const submitBtn = root.querySelector('#btn-login-submit');
      const pinInput = root.querySelector('#login-pin');
      const staffSelect = root.querySelector('#login-staff');
      const doLogin = async () => {
        submitBtn.disabled = true;
        try {
          const res = await apiPost('auth.php', { staff_id: staffSelect.value, pin: pinInput.value });
          root.innerHTML = '';
          resolve(res.user);
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Login failed', true);
          submitBtn.disabled = false;
        }
      };
      submitBtn.addEventListener('click', doLogin);
      pinInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') void doLogin(); });
      pinInput.focus();
    });
  } catch {
    return null;
  }
}

initScanListener((uid) => showTapOverlay(uid));
ensureAuthenticated().then(() => renderApp());

const splash = document.getElementById('splash-screen');
if (splash) {
  setTimeout(() => {
    splash.classList.add('hide');
    setTimeout(() => splash.remove(), 550);
  }, 1400);
}
