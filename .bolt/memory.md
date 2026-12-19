# Project memory

## Product intent & audience

- Best Snooker Academy: production-grade web app for managing a snooker club — prepaid RFID card billing, live table management, and CRM.
- Stack: Vite + React + TypeScript + Tailwind CSS + Supabase; lucide-react for icons; `@/` path alias for imports.
- Users: counter staff and club owner; customers are Indian, rupee-denominated (₹).

## Brand personality & voice

- Operations-first and polished: black and white surfaces with vivid yellow (`#FFFF00`) accents; state colors remain distinct for active play, low balance and reserved tables.
- Friendly, transactional messaging for staff; marketing messages (win-back, birthday) are WhatsApp-style, one-click sends.

## Visual design & UX direction

- Home is a Live Floor: stat strip (today's revenue, active tables, players, hourly sparkline), 5 tables as top-down snooker table graphics with status glows, Winner Stays table with champion flame badge and challenger queue, activity feed, alerts, floor-map/list toggle.
- Card tap UX: full-screen tap feedback animation with customer, tier, balance; success/error sounds; hardware reader works globally; F9 + "Simulate Tap" button for demos (blocked and unknown card flows, "Register this card" CTA).
- CRM uses tier-gradient virtual wallet cards with chip graphic; profiles include timeline, peak hours, favourite table.
- Component conventions: motion via framer-motion; Button typing conflicts were resolved centrally in `ui.tsx` — reuse that pattern for animated buttons.

## Decisions, constraints & rationale

- Hooks must be declared after their handlers are defined — a card-scan listener registered before its handler caused a blank-page crash (fixed; keep this ordering).
- Money safety: all wallet debits/credits run inside Postgres functions with row locking, no negative balances, idempotency keys to prevent double-charge on repeated taps; ledger is append-only; refunds/adjustments are owner-only with required reason and audit logging.
- Recharge flow: ₹100/200/500/1000 chips, Cash/UPI; automatic bonus credit rule (₹1000 → +₹100); printable receipts.
- Seeded data: 20 Indian customers, 60 days of history so the floor looks live on open; 18 automated tests cover pricing math.
- Cards support block/unblock/replace with balance transfer; every rate/rule editable in Settings.
- README documents setup and reader testing.

## Open questions & assumptions

- Assumed a single club with 5 tables; multi-club support not addressed.
- USB RFID readers behave as keyboard input (typing UID + newline) — other reader hardware untested.
- WhatsApp messaging is one-click manual send; no API integration assumed.