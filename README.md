# Best Snooker Academy

**BS Academy** is the compact app name.

A prepaid-card billing, live table management and CRM system for a snooker play area
with 5 tables. Built with React, TypeScript, Vite, Tailwind CSS, Framer Motion,
React Router, Recharts and Supabase (Postgres + Row Level Security + RPC functions).

## How the business works

1. A customer pays at the counter (Cash or UPI) and is issued a prepaid RFID card.
   The card only stores its UID — the balance lives in the database.
2. To play, the member taps the card. Best Snooker Academy finds the wallet and starts a session
   on a table, billing per the configured pricing rules.
3. Recharges go through the Counter screen; every rupee movement is an append-only
   ledger entry created by atomic Postgres functions (no negative balances, no double
   charges thanks to idempotency keys).
4. A second game type, **Winner Stays** (loser's game), charges per frame and keeps the
   winner on the table while challengers queue.

## What's inside

- **Live Floor** — the hero dashboard: club pulse strip (revenue, active tables, players,
  hourly sparkline), 5 tables as top-down SVG snooker tables with live timers, running
  bills, low-balance pulses, reserved states, Winner Stays champions with streak flames,
  plus activity and alert panels.
- **Counter** — fast front desk: new customer + issue card, recharge with quick-amount
  chips and Cash/UPI, customer lookup, printable receipt.
- **Customers (CRM)** — segments (New / Regular / VIP / Dormant / Low balance), loyalty
  tiers with editable thresholds, customer profiles with virtual wallet card, timeline,
  peak hours, favourite table; marketing tools (win-back list, birthdays, top 10,
  one-click WhatsApp templates with wa.me links); package sales.
- **Cards** — issue, block, unblock, replace (balance moves atomically with an audit entry).
- **Wallet & Ledger** — append-only ledger with filters and CSV export; owner-only
  refunds and adjustments that require a reason.
- **Sessions** — full history with a detail drawer showing the exact billing breakdown.
- **Winner Stays board** — champion, challenger queue, frame history, streaks and a
  wins leaderboard.
- **Bookings** — day/week reservation calendar per table.
- **Canteen** — catalogue with wallet or cash/UPI sales tied to the active session.
- **Analytics** — revenue by day, peak-hours heatmap, table utilisation, top-up vs usage,
  wallet liability, daily close (cash vs UPI) with CSV export.
- **Staff & Roles, Audit Log, Settings** — owner/staff split, before/after audit entries,
  and every rate, rule and table editable in Settings.

## Design direction

White surfaces, black text and details, and restrained yellow (`#FFFF00`) accents.
Bricolage Grotesque headings pair with Inter interface text; the light theme is the
default, with a dark-theme toggle, touch-friendly controls and a command palette
(Ctrl/Cmd+K). The full academy name is used in the desktop shell and metadata; BS
Academy is reserved for compact surfaces.


## RFID card reader integration

The USB reader behaves like a keyboard: it types the UID very fast and presses Enter.

- `src/lib/useScanListener.ts` listens globally (no input focus needed), detects fast
  key bursts (< 50 ms between keys) ending with Enter, normalises the UID
  (trim + uppercase) and ignores duplicates within 2 seconds.
- On every scan the app plays a success/error sound (Web Audio) and shows a full-screen
  card-tap animation with the customer's name, tier and balance.
- Without hardware, open **Simulate Tap** (F9 or the header button) to tap any demo
  card — including a blocked card and an unknown UID to test the error flows — or paste
  a UID manually.

To test with real hardware: plug in the reader, open any screen, and tap a card —
the UID arrives as keystrokes and the app reacts.

## Supabase

Schema, RLS and seed data were applied as migrations (see `supabase/migrations/`):
19 tables covering settings, loyalty tiers, bonus rules, game types, club tables,
customers, cards, wallets, an append-only `wallet_transactions` ledger, sessions,
frames, queue entries, bookings, products, product_sales, packages,
customer_packages, audit logs and staff profiles.

All money movements run through Postgres functions (`apply_ledger`, `topup_wallet`,
`start_snooker_session`, `stop_snooker_session`, `extend_slot`, `pause_session`,
`resume_session`, `start_winner_stays`, `record_frame`, `charge_wallet_for_sale`,
`transfer_card_balance`) which lock wallet rows, enforce non-negative balances, use
idempotency keys, and use the database clock as the authoritative timer.

## Seeded demo data

5 tables (2 playing, 1 reserved, 1 Winner Stays live with a 3-frame streak, 1 free),
20 Indian customers across tiers, 23 cards, wallets with varied balances, 60 days of
session and top-up history, 2 staff users, canteen products, packages and bookings.

## Tests

Pricing and money-formatting rules are covered in `src/lib/pricing.test.ts`
(18 assertions: per-minute minimums and rounding, fixed slots, balance capping,
Indian ₹ formatting). Run them with `npx tsx src/lib/pricing.test.ts`.

## Commands

- `npm run dev` — start the dev server
- `npm run build` — production build
- `npm run typecheck` — TypeScript check
