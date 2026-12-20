export async function apiGet(endpoint, fallback) {
  try {
    const res = await fetch(`api/${endpoint}`);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    if (data && data.error) throw new Error(data.error);
    return data;
  } catch {
    return fallback;
  }
}

function fallbackPost(endpoint, payload) {
  if (endpoint === 'tables.php') {
    const t = DEMO_STATE.tables.find((x) => x.id === payload.id);
    if (t && payload.action === 'start') {
      t.status = 'playing';
      t.player = payload.player || 'Walk-in Player';
      t.started_at = new Date().toISOString();
      t.balance = 500;
    } else if (t && payload.action === 'stop') {
      t.status = 'free';
      t.player = null;
      t.started_at = null;
    }
    return { ok: true, demo: true };
  }
  if (endpoint === 'topup.php') {
    const c = DEMO_STATE.customers.find((x) => x.id === payload.customer_id);
    if (c) {
      c.balance += Number(payload.amount || 0);
      DEMO_STATE.ledger.unshift({
        id: 'l' + Date.now(),
        time: new Date().toISOString(),
        customer: c.name,
        type: 'topup',
        method: payload.method || 'UPI',
        amount: Number(payload.amount || 0),
        balance_after: c.balance,
        note: 'Counter recharge',
      });
    }
    return { ok: true, demo: true };
  }
  if (endpoint === 'customers.php') {
    DEMO_STATE.customers.unshift({
      id: 'c' + Date.now(),
      name: payload.name,
      phone: payload.phone || '—',
      tier: 'New',
      segment: 'New',
      balance: Number(payload.balance || 0),
      card_uid: payload.card_uid,
      total_spent: 0,
      visits: 1,
    });
    DEMO_STATE.cards.unshift({
      uid: payload.card_uid,
      customer: payload.name,
      status: 'active',
      balance: Number(payload.balance || 0),
      issued_at: new Date().toISOString().slice(0, 10),
    });
    return { ok: true, demo: true };
  }
  if (endpoint === 'cards.php') {
    const card = DEMO_STATE.cards.find((x) => x.uid === payload.uid);
    if (card) card.status = payload.status;
    return { ok: true, demo: true };
  }
  if (endpoint === 'winner_stays.php') {
    const ws = DEMO_STATE.tables.find((t) => t.game_type === 'winner_stays');
    if (ws) ws.streak = (ws.streak || 0) + 1;
    return { ok: true, demo: true };
  }
  if (endpoint === 'bookings.php') {
    DEMO_STATE.bookings.unshift({
      id: 'b' + Date.now(),
      table: payload.table || 'Table 5',
      customer: payload.customer || 'Walk-in',
      time: payload.time || '21:00 – 22:00',
      status: 'confirmed',
    });
    return { ok: true, demo: true };
  }
  if (endpoint === 'canteen.php') {
    const p = DEMO_STATE.products.find((x) => x.id === payload.id);
    if (p && p.stock > 0) p.stock -= 1;
    saveDemoState();
    return { ok: true, demo: true };
  }
  saveDemoState();
  return { ok: true, demo: true };
}

const DEMO_STORAGE_KEY = 'snooker_demo_state_v1';

export function saveDemoState() {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(DEMO_STATE));
  } catch {
    // ignore storage quota errors
  }
}

export async function apiPost(endpoint, payload) {
  try {
    const res = await fetch(`api/${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const text = await res.text();
    const data = JSON.parse(text);
    if (!res.ok || data.error) {
      throw new Error(data.error || 'Request failed');
    }
    return data;
  } catch {
    return fallbackPost(endpoint, payload);
  }
}

export const DEMO_STATE = {
  tables: [
    { id: 't1', name: 'Table 1', type: 'Full Snooker (12ft)', status: 'playing', player: 'Arjun Mehta', card_uid: 'RFID-1001', started_at: new Date(Date.now() - 42 * 60000).toISOString(), rate_per_min: 4, balance: 620, game_type: 'snooker' },
    { id: 't2', name: 'Table 2', type: 'Full Snooker (12ft)', status: 'playing', player: 'Vikram Rao', card_uid: 'RFID-1002', started_at: new Date(Date.now() - 18 * 60000).toISOString(), rate_per_min: 4, balance: 140, game_type: 'snooker' },
    { id: 't3', name: 'Table 3', type: 'Pool / 8-Ball', status: 'reserved', player: 'Karthik S', card_uid: 'RFID-1003', started_at: null, rate_per_min: 3, balance: 850, game_type: 'pool' },
    { id: 't4', name: 'Table 4', type: 'Winner Stays', status: 'winner_stays', player: 'Rohan Das', card_uid: 'RFID-1004', started_at: new Date(Date.now() - 25 * 60000).toISOString(), rate_per_min: 0, frame_rate: 60, streak: 3, balance: 1120, game_type: 'winner_stays' },
    { id: 't5', name: 'Table 5', type: 'Full Snooker (12ft)', status: 'free', player: null, card_uid: null, started_at: null, rate_per_min: 4, balance: 0, game_type: 'snooker' },
  ],
  customers: [
    { id: 'c1', name: 'Arjun Mehta', phone: '+91 98765 43210', tier: 'VIP', segment: 'VIP', balance: 620, card_uid: 'RFID-1001', total_spent: 14200, visits: 38 },
    { id: 'c2', name: 'Vikram Rao', phone: '+91 98765 11223', tier: 'Regular', segment: 'Low balance', balance: 140, card_uid: 'RFID-1002', total_spent: 5400, visits: 15 },
    { id: 'c3', name: 'Karthik S', phone: '+91 98450 22334', tier: 'Gold', segment: 'Regular', balance: 850, card_uid: 'RFID-1003', total_spent: 9100, visits: 24 },
    { id: 'c4', name: 'Rohan Das', phone: '+91 99001 33445', tier: 'VIP', segment: 'VIP', balance: 1120, card_uid: 'RFID-1004', total_spent: 18500, visits: 52 },
    { id: 'c5', name: 'Siddharth Nair', phone: '+91 98111 44556', tier: 'New', segment: 'New', balance: 500, card_uid: 'RFID-1005', total_spent: 500, visits: 1 },
  ],
  cards: [
    { uid: 'RFID-1001', customer: 'Arjun Mehta', status: 'active', balance: 620, issued_at: '2026-10-01' },
    { uid: 'RFID-1002', customer: 'Vikram Rao', status: 'active', balance: 140, issued_at: '2026-10-12' },
    { uid: 'RFID-1003', customer: 'Karthik S', status: 'active', balance: 850, issued_at: '2026-10-18' },
    { uid: 'RFID-1004', customer: 'Rohan Das', status: 'active', balance: 1120, issued_at: '2026-09-20' },
    { uid: 'RFID-1099', customer: 'Blocked Demo', status: 'blocked', balance: 0, issued_at: '2026-09-01' },
  ],
  ledger: [
    { id: 'l1', time: new Date(Date.now() - 15 * 60000).toISOString(), customer: 'Arjun Mehta', type: 'topup', method: 'UPI', amount: 1000, balance_after: 1620, note: 'Counter recharge' },
    { id: 'l2', time: new Date(Date.now() - 45 * 60000).toISOString(), customer: 'Rohan Das', type: 'frame', method: 'Wallet', amount: -60, balance_after: 1120, note: 'Winner Stays Frame #3' },
    { id: 'l3', time: new Date(Date.now() - 90 * 60000).toISOString(), customer: 'Vikram Rao', type: 'canteen', method: 'Wallet', amount: -80, balance_after: 140, note: 'Cold Coffee + Water' },
  ],
  sessions: [
    { id: 's1', table: 'Table 1', customer: 'Arjun Mehta', game_type: 'Snooker', duration_min: 42, amount: 168, status: 'active', started_at: new Date(Date.now() - 42 * 60000).toISOString() },
    { id: 's2', table: 'Table 2', customer: 'Vikram Rao', game_type: 'Snooker', duration_min: 18, amount: 72, status: 'active', started_at: new Date(Date.now() - 18 * 60000).toISOString() },
    { id: 's3', table: 'Table 5', customer: 'Karthik S', game_type: 'Snooker', duration_min: 60, amount: 240, status: 'completed', started_at: new Date(Date.now() - 180 * 60000).toISOString() },
  ],
  queue: [
    { pos: 1, name: 'Siddharth Nair', card_uid: 'RFID-1005' },
    { pos: 2, name: 'Karthik S', card_uid: 'RFID-1003' },
  ],
  bookings: [
    { id: 'b1', table: 'Table 3', customer: 'Karthik S', time: '19:00 – 20:00', status: 'confirmed' },
    { id: 'b2', table: 'Table 1', customer: 'Arjun Mehta', time: '20:30 – 22:00', status: 'confirmed' },
  ],
  products: [
    { id: 'p1', name: 'Cold Coffee', category: 'Beverages', price: 60, stock: 24 },
    { id: 'p2', name: 'Mineral Water (1L)', category: 'Beverages', price: 20, stock: 48 },
    { id: 'p3', name: 'Masala Maggi', category: 'Snacks', price: 50, stock: 18 },
    { id: 'p4', name: 'Red Bull', category: 'Beverages', price: 125, stock: 15 },
  ],
  staff: [
    { id: 'st1', name: 'Visagan', role: 'Owner', status: 'active' },
    { id: 'st2', name: 'Manoj', role: 'Counter Staff', status: 'active' },
  ],
  audit: [
    { id: 'a1', time: new Date(Date.now() - 30 * 60000).toISOString(), actor: 'Visagan', action: 'Updated Table 1 rate', detail: '₹3.50/min → ₹4.00/min' },
    { id: 'a2', time: new Date(Date.now() - 120 * 60000).toISOString(), actor: 'Manoj', action: 'Issued card RFID-1005', detail: 'Customer: Siddharth Nair' },
  ],
};

try {
  const saved = localStorage.getItem(DEMO_STORAGE_KEY);
  if (saved) {
    Object.assign(DEMO_STATE, JSON.parse(saved));
  }
} catch {
  // ignore corrupted storage
}
