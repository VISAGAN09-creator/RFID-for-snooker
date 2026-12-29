# UI/UX Audit

## Scope inspected

Audited the existing React/Vite source in `src/`, its package manifest, README, and Supabase migrations. The prototype is a compact prepaid RFID card billing and live table management system for a five-table snooker club. It is not a static mockup: it includes page workflows and Supabase-backed data operations.

## Shared shell and visual system

- `App.tsx` routes 14 paths inside `AppShell`: Live Floor, Counter, Customers, Customer Profile, Cards, Ledger, Sessions, Winner Stays, Bookings, Canteen, Analytics, Staff, Audit Log, and Settings.
- The desktop shell uses a fixed 240px left navigation rail, animated Best Snooker Academy brand, active staff identity (“Ravi (Staff)”), sound toggle, and a full-height scrolling content column. Mobile uses a slide-in 256px navigation drawer and compact header.
- Header actions include command palette (Ctrl/Cmd+K), simulated RFID tap (F9), and light/dark theme toggle. `ScanGateway` provides a global keyboard-wedge scan handler and tap feedback overlay.
- Styling uses Tailwind utilities plus shared UI primitives in `src/components/ui.tsx`. The palette is black/white with bright yellow accents; headings use Bricolage Grotesque, body text Inter, and monospace details JetBrains Mono. Fonts are declared by family but no local font assets are present in the repository.
- Common patterns include page title/subtitle/actions, statistic cards, bordered dark/light surfaces, data tables, badges, searchable lists, modal dialogs, drawers, toast feedback, empty states, and responsive grid/card layouts. Page content scrolls within the shell. Framer Motion supplies route, drawer, brand, and overlay animation; Lucide React supplies icons.
- Most prototype forms are inline modals or page panels. Confirmation is generally by action-specific modal; toast messages report outcomes. Empty states are implemented on the major data screens. Loading and database-error handling lives in the store/provider and screen-level fallbacks.
- Theme preference and some UI preferences use browser localStorage. Persistent business data is read/written through Supabase; the README says the app is backed by PostgreSQL and RLS/RPC, with 19 tables and demo data.
- The CSS defines keyboard focus-visible styling, reduced-motion handling, touch-sized controls, and responsive breakpoints. No separate image asset collection is present in the source inventory; table diagrams and icons are SVG/Lucide.

## Page-by-page audit

| Page / route | Purpose and presentation | Existing actions and data |
|---|---|---|
| Live Floor `/` | Main operations dashboard: club pulse, revenue and activity indicators, live table map rendered with snooker-table SVGs, timers/bills, low-balance and reservation states, Winner Stays champion/queue, activity and alerts. | Change floor view; scan/tap feedback; start, pause, resume/extend, or stop a session; record Winner Stays frame results. Uses settings, tables, customers, cards/wallets, active sessions, frames, queue, and activity. |
| Counter `/counter` | Front desk with new member/card issuance, wallet recharge, customer lookup, quick amount/payment choices, and printable receipt. | Register customer; issue card; choose Cash/UPI; recharge wallet; search/select customer in existing UI; print receipt. Uses customers/cards/wallets/ledger and settings. Recharge currently has a customer picker path; strict card-first policy is a migration requirement that changes this flow. |
| Customers `/customers` | CRM list with search, segments (New/Regular/VIP/Dormant/Low balance), loyalty tier styling, and marketing tools. | Search and segment; navigate to profile; marketing modal with win-back/birthday WhatsApp templates; edit loyalty thresholds/perks; navigate to Counter to create a member. Uses customer, wallet, card, tier, and settings data. |
| Customer Profile `/customers/:id` | Member detail with virtual wallet card, profile metrics/timeline, peak hours and favourite table, packages/history. | Back; save notes; sell package; open WhatsApp template. Reads profile, wallet, card, transactions/sessions and package data. Customer edit/deactivate controls are not evident here. |
| Cards `/cards` | RFID card register and status table. | Issue, block/unblock, and replace a card; replacement moves balance with an audit entry. The screen states “MIFARE 13.56 MHz,” but no hardware is present and README separately assumes keyboard emulation; reconcile before hardware integration. |
| Ledger `/ledger` | Append-only wallet history with filters and CSV export. | Search/filter/export; owner-labelled refund and adjustment dialogs with required reason. Uses wallet transaction history and staff identity. Current UI labels owner controls, while a backend login/role system is not present in the React routes. |
| Sessions `/sessions` | Game session history with search/filter and billing detail drawer. | Search/filter, export CSV, inspect exact billing breakdown. Reads sessions, customers, tables, pricing snapshots. |
| Winner Stays `/winner-stays` | Loser-pays frame game board with champion, streak, queue, and frame history. | Add/remove challengers, start flow, record winner/frame result. Uses table configuration, frame fee/payer, queue, customers, frames, and wallet ledger. |
| Bookings `/bookings` | Day/week table reservation calendar. | Change day/week view, navigate date, return to today, create booking, update booking status from calendar. Reads tables and bookings; reservation states feed the Live Floor. |
| Canteen `/canteen` | Product catalogue and cart for snacks/drinks. | Add/remove cart quantities, choose Cash/UPI/Wallet, select customer/session, checkout. Wallet sales debit via RPC; cash/UPI sales are recorded as product sales. Uses products, customers, active sessions, and ledger. |
| Analytics `/analytics` | Revenue, peak-hour heatmap, table usage, top-up vs usage, wallet liability, daily close. | Select date range; export report and daily-close CSV. Derived from sessions, ledger, and sales data. |
| Staff `/staff` | Staff and role view. | Displays the staff profile list and owner/staff responsibility text. Existing screen renders an empty state when no profiles exist; this is not an authentication/login flow. |
| Audit Log `/audit` | Sensitive-action history with actor/action/entity/before/after. | Review audit rows. Empty state is present; underlying audit writes are performed from various API workflows. |
| Settings `/settings` | Club identity, pricing/billing rules, table setup, sound/theme controls. | Edit/save settings and table rates/types/status; sound and theme toggles. Data is stored in Supabase; table updates are invoked directly from the page. |

## Shared interactions and data behavior

- `useScanListener.ts` listens globally for rapid keyboard input ending in Enter, requires 4 characters, uppercases, and deduplicates within 2 seconds. This is specifically a keyboard-wedge implementation, not a generic USB/serial reader implementation.
- `SimulateTapDrawer` allows manual UID entry and seeded demo card/unknown/blocked-card examples; it triggers the same tap flow but does not itself verify physical hardware.
- `ClubProvider` loads the shared application data and exposes refresh/activity helpers. `src/lib/api.ts` uses Supabase table queries and RPC functions. `pricing.ts` contains matching client-side display estimates; database RPCs remain authoritative for wallet/session operations.
- Search, filters, sorting, date navigation, calculations, modals and CSV generation are implemented in React/TypeScript. The pure pricing helper has a local assertion-style test file (`src/lib/pricing.test.ts`).
- Prototype data is not wholly fake: README describes applied migrations and seeded records; API errors are caught and surfaced via toast/store state. However no credentials/config files appear in the file inventory, and the source falls back to a placeholder Supabase client URL/key when environment variables are missing.

## Dependencies and assets

- Frontend: React 18, TypeScript, Vite, React Router 7, Tailwind CSS, Framer Motion, Lucide React, Recharts, Supabase JS v2.
- Build tooling: TypeScript, ESLint, Vite, PostCSS, Tailwind, Autoprefixer.
- Backend/data: Supabase client and PostgreSQL migrations (not PHP/MySQL today). Existing migrations contain schema, seed/demo data, and transactional RPC functions.
- No PHP application, PDO code, MySQL schema, Composer dependencies, or local font/image bundle exists yet. XAMPP is installed on this workstation at `C:\xampp`; PHP is not on the shell PATH. MySQL CLI is present.

## Ambiguities and risks identified

- Physical RFID protocol is unsettled. README describes a USB keyboard-wedge reader, while Cards claims MIFARE 13.56 MHz. Neither proves future device characteristics.
- Existing pricing supports per-minute and fixed-slot billing, minimum charge, rounding, Winner Stays frame payer, and bonuses. The requested PHP proposal describes hourly pricing and a new billing-rounding policy. Preserve the prototype policy where possible; do not replace it with a different rule without an explicit product decision.
- Existing app has Staff and role displays and owner-only-labelled actions, but no authentication page or authentication backend. Real PHP authentication requires setup/first-login and role rules.
- Existing system includes Winner Stays, bookings, canteen, packages, loyalty tiers, bonus rules, pause/resume, and session extension beyond the simpler suggested schema. Dropping these would violate preservation.
- No Supabase configuration is present in the inspected root inventory, so current live connectivity cannot be confirmed from this checkout alone.
