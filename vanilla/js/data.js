export async function apiGet(endpoint) {
  const response = await fetch(`api/${endpoint}`, {
    headers: { Accept: 'application/json' },
  });
  const data = await readResponse(response);
  if (!response.ok || data?.error) {
    throw new Error(data?.error || `Request failed (${response.status})`);
  }
  syncDemoState(endpoint, data);
  return data;
}

function syncDemoState(endpoint, data) {
  const [path, query = ''] = endpoint.split('?');
  if (path === 'tables.php' && Array.isArray(data)) DEMO_STATE.tables = data;
  if (path === 'customers.php' && Array.isArray(data)) DEMO_STATE.customers = data;
  if (path === 'cards.php' && Array.isArray(data)) DEMO_STATE.cards = data;
  if (path === 'ledger.php' && Array.isArray(data)) DEMO_STATE.ledger = data;
  if (path === 'bookings.php' && Array.isArray(data)) DEMO_STATE.bookings = data;
  if (path === 'canteen.php' && Array.isArray(data)) DEMO_STATE.products = data;
  if (path === 'sessions.php' && Array.isArray(data)) DEMO_STATE.sessions = data;
  if (path === 'admin.php') {
    const params = new URLSearchParams(query);
    if (params.get('type') === 'settings' && data && typeof data === 'object') {
      DEMO_STATE.settings = data;
    }
    if (params.get('type') === 'staff' && Array.isArray(data)) {
      DEMO_STATE.staff = data;
    }
    if (params.get('type') === 'audit' && Array.isArray(data)) {
      DEMO_STATE.audit = data;
    }
  }
}

export async function apiPost(endpoint, payload) {
  const response = await fetch(`api/${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await readResponse(response);
  if (!response.ok || data?.error) {
    throw new Error(data?.error || `Request failed (${response.status})`);
  }
  return data;
}

async function readResponse(response) {
  try {
    return await response.json();
  } catch {
    throw new Error(`The PHP API returned an invalid response (${response.status}).`);
  }
}

export const DEMO_STATE = {
  tables: [],
  customers: [],
  cards: [],
  ledger: [],
  sessions: [],
  queue: [],
  bookings: [],
  products: [],
  staff: [],
  audit: [],
  settings: null,
};
