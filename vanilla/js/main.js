import { BRAND } from './config.js';
import { icon } from './icons.js';
import { initScanListener } from './scanListener.js';
import { dispatchRfidTap, openSimulateTapModal } from './tapModal.js';
import { renderLiveFloor } from './pages/liveFloor.js';
import { renderCounter } from './pages/counter.js';
import { renderCustomers } from './pages/customers.js';
import { renderCards } from './pages/cards.js';
import { renderLedger } from './pages/ledger.js';
import { renderSessions } from './pages/sessions.js';
import { renderWinnerStays } from './pages/winnerStays.js';
import { renderBookings } from './pages/bookings.js';
import { renderAnalytics } from './pages/analytics.js';
import { renderStaff } from './pages/staff.js';
import { renderAudit } from './pages/audit.js';
import { renderSettings } from './pages/settings.js';
import { renderCustomerProfile } from './pages/customerProfile.js';
import { apiGet, apiPost } from './data.js';
import { escapeHtml, showToast } from './utils.js';

const ROUTES = [
  { id: 'live', label: 'Live Floor', group: 'Operations', icon: 'floor', render: renderLiveFloor },
  { id: 'counter', label: 'Counter', group: 'Operations', icon: 'counter', render: renderCounter },
  { id: 'winner-stays', label: 'Winner Stays', group: 'Operations', icon: 'trophy', render: renderWinnerStays },
  { id: 'bookings', label: 'Bookings', group: 'Operations', icon: 'calendar', render: renderBookings },
  { id: 'customers', label: 'Customers', group: 'Members', icon: 'users', render: renderCustomers },
  { id: 'cards', label: 'Cards', group: 'Members', icon: 'rfid', render: renderCards },
  { id: 'ledger', label: 'Wallet & Ledger', group: 'Finance', icon: 'wallet', render: renderLedger },
  { id: 'sessions', label: 'Sessions', group: 'Finance', icon: 'clock', render: renderSessions },
  { id: 'analytics', label: 'Analytics', group: 'Club Admin', icon: 'chart', render: renderAnalytics },
  { id: 'staff', label: 'Staff & Roles', group: 'Club Admin', icon: 'shield', render: renderStaff },
  { id: 'audit', label: 'Audit Log', group: 'Club Admin', icon: 'audit', render: renderAudit },
  { id: 'settings', label: 'Settings', group: 'Club Admin', icon: 'settings', render: renderSettings },
];

const NAV_GROUPS = ['Operations', 'Members', 'Finance', 'Club Admin'];
let currentUser = null;

function applyTheme(dark) {
  document.documentElement.classList.toggle('dark', dark);
  localStorage.setItem(BRAND.themeStorageKey, dark ? 'dark' : 'light');
}

function getCurrentRoute() {
  const rawHash = (location.hash || '#/live').replace(/^#\/?/, '');
  const pathOnly = rawHash.split('?')[0];
  if (pathOnly.startsWith('customer/')) {
    return { id: 'customers', label: 'Customer Profile', render: renderCustomerProfile };
  }
  return ROUTES.find((r) => r.id === pathOnly) || ROUTES[0];
}

function closeMobileSidebar() {
  document.getElementById('sidebar')?.classList.remove('is-open');
  document.getElementById('sidebar-backdrop')?.classList.remove('is-open');
}

function openMobileSidebar() {
  document.getElementById('sidebar')?.classList.add('is-open');
  document.getElementById('sidebar-backdrop')?.classList.add('is-open');
}

function getInitials(name) {
  return String(name || 'ST')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('') || 'ST';
}

function renderSidebar(activeId) {
  const sidebar = document.getElementById('sidebar');
  if (!sidebar) return;

  const staffName = currentUser?.name || 'Counter Staff';
  const staffRole = currentUser?.role || 'Active shift';

  sidebar.innerHTML = `
    <div class="sidebar-brand">
      <img src="assets/logo.jpg?v=2" alt="${escapeHtml(BRAND.fullName)}" class="brand-logo" width="36" height="36" />
      <div style="min-width:0;">
        <div class="brand-title">${escapeHtml(BRAND.shortName)}</div>
        <div class="brand-sub">Academy Management</div>
      </div>
    </div>
    <nav class="nav-scroll" aria-label="Operations sections">
      ${NAV_GROUPS.map((group) => {
        const items = ROUTES.filter((r) => r.group === group);
        return `
          <div class="nav-group-label">${escapeHtml(group)}</div>
          ${items.map((r) => `
            <a href="#/${r.id}" class="nav-item ${r.id === activeId ? 'active' : ''}" ${r.id === activeId ? 'aria-current="page"' : ''}>
              ${icon(r.icon, 16, 'nav-icon')}
              <span>${escapeHtml(r.label)}</span>
            </a>
          `).join('')}
        `;
      }).join('')}
    </nav>
    <div class="sidebar-footer">
      <div class="staff-pill">
        <div class="staff-avatar">${escapeHtml(getInitials(staffName))}</div>
        <div style="min-width:0;">
          <div class="staff-name">${escapeHtml(staffName)}</div>
          <div class="staff-role">${escapeHtml(staffRole)}</div>
        </div>
      </div>
      ${currentUser ? `
        <button type="button" id="btn-staff-logout" class="btn btn-quiet btn-sm" title="Sign out" aria-label="Sign out">
          ${icon('logout', 15)}
        </button>
      ` : ''}
    </div>
  `;

  sidebar.querySelectorAll('a.nav-item').forEach((link) => {
    link.addEventListener('click', closeMobileSidebar);
  });

  sidebar.querySelector('#btn-staff-logout')?.addEventListener('click', async () => {
    try {
      await apiPost('auth.php', { action: 'logout' });
      currentUser = null;
      await ensureAuthenticated();
      await renderApp();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Sign out failed', true);
    }
  });
}

function openCommandPalette() {
  const root = document.getElementById('modal-root');
  if (!root) return;
  let query = '';

  const draw = () => {
    const matches = ROUTES.filter((r) =>
      r.label.toLowerCase().includes(query.toLowerCase()) ||
      r.group.toLowerCase().includes(query.toLowerCase())
    );
    root.innerHTML = `
      <div class="modal-backdrop" id="cmd-backdrop">
        <div class="modal-box" style="max-width:460px;" role="dialog" aria-modal="true" aria-labelledby="cmd-title">
          <div class="modal-header">
            <h3 id="cmd-title">Jump to section</h3>
            <button type="button" class="btn btn-sm" id="cmd-close" aria-label="Close">${icon('close', 14)}</button>
          </div>
          <div class="field">
            <label for="cmd-search">Filter sections</label>
            <input id="cmd-search" class="input" placeholder="Type Counter, Live Floor, Ledger..." value="${escapeHtml(query)}" />
          </div>
          <div style="display:flex;flex-direction:column;gap:var(--space-2xs);max-height:320px;overflow-y:auto;">
            ${matches.map((r) => `
              <a href="#/${r.id}" class="btn" style="justify-content:space-between;" data-cmd-link>
                <span style="display:inline-flex;align-items:center;gap:var(--space-xs);">${icon(r.icon, 15)} <span>${escapeHtml(r.label)}</span></span>
                <span style="font-size:var(--text-xs);color:var(--color-muted);">${escapeHtml(r.group)}</span>
              </a>
            `).join('') || `<p style="font-size:var(--text-sm);color:var(--color-muted);padding:var(--space-sm) 0;">No matching section.</p>`}
          </div>
        </div>
      </div>
    `;
    const close = () => { root.innerHTML = ''; };
    root.querySelector('#cmd-close').addEventListener('click', close);
    root.querySelector('#cmd-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'cmd-backdrop') close();
    });
    root.querySelectorAll('[data-cmd-link]').forEach((a) => a.addEventListener('click', close));

    const input = root.querySelector('#cmd-search');
    input.addEventListener('input', (e) => {
      query = e.target.value;
      draw();
      const nextInput = root.querySelector('#cmd-search');
      if (nextInput) {
        nextInput.focus();
        nextInput.setSelectionRange(query.length, query.length);
      }
    });
    input.focus();
  };

  draw();
}

function renderTopbar(route) {
  const topbar = document.getElementById('topbar');
  if (!topbar) return;
  const isDark = document.documentElement.classList.contains('dark');
  topbar.innerHTML = `
    <div class="topbar-left">
      <button type="button" id="btn-mobile-menu" class="btn btn-sm mobile-menu-btn" aria-label="Open navigation">
        ${icon('menu', 16)}
      </button>
      <span class="topbar-title">${escapeHtml(route.label)}</span>
    </div>
    <div class="topbar-actions">
      <span id="topbar-rfid-status" class="rfid-pill" title="USB keyboard-wedge RFID reader active">
        ${icon('rfid', 14)}
        <span>RFID Ready</span>
      </span>
      <button type="button" id="btn-cmd-k" class="btn btn-sm">
        ${icon('search', 14)}
        <span>Jump to</span>
        <span class="mono" style="font-size:var(--text-xs);color:var(--color-muted);">Ctrl+K</span>
      </button>
      <button type="button" id="btn-sim-tap" class="btn btn-sm">
        ${icon('rfid', 14)}
        <span>Simulate Tap</span>
        <span class="mono" style="font-size:var(--text-xs);color:var(--color-muted);">F9</span>
      </button>
      <button type="button" id="btn-theme-toggle" class="btn btn-sm" aria-label="Toggle color theme">
        ${icon(isDark ? 'sun' : 'moon', 14)}
        <span>${isDark ? 'Light' : 'Dark'}</span>
      </button>
    </div>
  `;

  topbar.querySelector('#btn-mobile-menu')?.addEventListener('click', openMobileSidebar);
  topbar.querySelector('#btn-cmd-k')?.addEventListener('click', openCommandPalette);
  topbar.querySelector('#btn-sim-tap')?.addEventListener('click', openSimulateTapModal);
  topbar.querySelector('#btn-theme-toggle')?.addEventListener('click', () => {
    applyTheme(!document.documentElement.classList.contains('dark'));
    renderTopbar(route);
  });
}

async function renderApp() {
  const route = getCurrentRoute();
  renderSidebar(route.id);
  renderTopbar(route);
  const content = document.getElementById('page-content');
  if (!content) return;

  try {
    await route.render(content);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The requested page could not be loaded.';
    console.error(`Unable to render ${route.label}:`, error);
    content.innerHTML = `
      <div class="panel" role="alert">
        <h2 style="margin-bottom:var(--space-xs);">Unable to load ${escapeHtml(route.label)}</h2>
        <p style="margin-bottom:var(--space-md);color:var(--color-muted);">${escapeHtml(message)}</p>
        <button type="button" class="btn btn-primary" id="btn-retry-page">${icon('refresh', 15)} Try again</button>
      </div>
    `;
    content.querySelector('#btn-retry-page')?.addEventListener('click', () => { void renderApp(); });
    showToast(message, true);
  }
}

async function ensureAuthenticated() {
  try {
    const auth = await apiGet('auth.php');
    if (auth.authenticated && auth.user) {
      currentUser = auth.user;
      return auth.user;
    }

    return await new Promise((resolve) => {
      const root = document.getElementById('modal-root');
      const staff = auth.staff || [];
      root.innerHTML = `
        <div class="modal-backdrop">
          <div class="modal-box" style="max-width:400px;" role="dialog" aria-modal="true" aria-labelledby="login-title">
            <div style="display:flex;align-items:center;gap:var(--space-sm);margin-bottom:var(--space-md);">
              <img src="assets/logo.jpg?v=2" alt="${escapeHtml(BRAND.fullName)}" class="brand-logo" width="36" height="36" />
              <div>
                <h3 id="login-title">Staff Sign In</h3>
                <p style="font-size:var(--text-xs);color:var(--color-muted);">Select profile and enter club PIN (default: 1234).</p>
              </div>
            </div>
            <div class="field">
              <label for="login-staff">Staff Member</label>
              <select id="login-staff" class="select">
                ${staff.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)} (${escapeHtml(s.role)})</option>`).join('')}
              </select>
            </div>
            <div class="field" style="margin-bottom:var(--space-md);">
              <label for="login-pin">Club PIN</label>
              <input id="login-pin" type="password" class="input mono" placeholder="Enter PIN" autocomplete="current-password" />
            </div>
            <button type="button" id="btn-login-submit" class="btn btn-primary btn-block">Sign In to Counter</button>
          </div>
        </div>
      `;
      const submitBtn = root.querySelector('#btn-login-submit');
      const pinInput = root.querySelector('#login-pin');
      const staffSelect = root.querySelector('#login-staff');
      const doLogin = async () => {
        submitBtn.disabled = true;
        submitBtn.setAttribute('aria-busy', 'true');
        try {
          const res = await apiPost('auth.php', { staff_id: staffSelect.value, pin: pinInput.value });
          currentUser = res.user;
          root.innerHTML = '';
          resolve(res.user);
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Login failed', true);
          submitBtn.disabled = false;
          submitBtn.removeAttribute('aria-busy');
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

// Init
applyTheme(localStorage.getItem(BRAND.themeStorageKey) === 'dark');
document.getElementById('sidebar-backdrop')?.addEventListener('click', closeMobileSidebar);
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

initScanListener((uid) => dispatchRfidTap(uid));
ensureAuthenticated().then(() => renderApp());
