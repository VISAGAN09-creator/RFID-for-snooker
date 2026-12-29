# Migration Plan

## Current state

The source of truth is a React/TypeScript/Vite application with 14 routes and a Supabase/PostgreSQL backend. The target is locally hosted PHP/PDO + MySQL under XAMPP, with Vanilla HTML/CSS/JavaScript. Existing layouts and workflows are the UI reference. The schema and operations include more than basic customers/recharge/games: Winner Stays, bookings, canteen, packages, tiers, bonus rules, session pause/extension, reporting, staff and audit.

## Work sequence

1. **Audit first:** complete `UI_UX_AUDIT.md`, `FEATURE_INVENTORY.md`, and this plan from repository evidence; retain mismatches and unresolved rules explicitly.
2. **Define MySQL data model:** map all existing prototype domains, not only the smaller suggested core list. Use DECIMAL money, foreign keys, unique constraints and indexes. Keep wallet history append-only and preserve card/session/frame/booking/package history.
3. **Build secure PHP foundation:** PDO config, session auth, password setup/change path, CSRF, escaping/validation/JSON helpers, role checks, controllers/services, error handling and audit writes.
4. **Port business workflows:** customers/cards first; card lookup and separate card assignment; card-first recharge with expiring scan authorization, server revalidation, idempotency and atomic ledger update; game/session start and completion with transactional wallet deduction; then Winner Stays, bookings, canteen, packages, ledger, settings and reports to cover all existing routes.
5. **Port UI with minimal visual drift:** translate shared shell/components and all routes to PHP includes and Vanilla JS; reuse current CSS tokens, page geometry and responsive behavior. Do not swap in a new CSS framework. Keep static operational display labels out of business logic.
6. **Prepare RFID seam:** define a JS scan event and PHP UID lookup independent of transport. Provide configurable development simulation using the same lookup endpoint. Keep HID keyboard emulation optional and serial pending exact reader details.
7. **XAMPP packaging and verification:** schema/seed, local config example, first-run admin password setup, README installation/troubleshooting, implementation report, then run PHP lint and practical financial/RFID workflows using available local services.

## Migration rules

- Existing SQL RPC behavior and `pricing.ts` are evidence for current financial semantics. Preserve these unless a product decision is documented; the suggested hourly-price formula is not interchangeable with the prototype's fixed-slot/per-minute rules.
- Keep data-changing operations in PHP services and MySQL transactions. The browser may estimate/preview values but cannot authorize or calculate a final charge.
- Avoid destructively translating Supabase demo seed rows into an unrelated production database. The new seed should contain settings and an admin bootstrap credential, with an explicit password change path. Demo business data should only be included if clearly labelled and intentionally required for local evaluation.
- RFID protocol remains unspecified. Do not mark a manually typed UID as a production-verified physical scan.
- Keep installation local/offline after dependencies are removed from the runtime; no Node or Composer runtime should be needed by XAMPP users.

## Verification plan

- Inspect every page/route and check desktop/mobile shell, theme, dialogs, search, filtering, tables, empty/error states, print and CSV.
- PHP syntax-check all application PHP files; import schema and seed in MySQL; verify FK/unique/index constraints.
- Exercise login, customer/card operations, card-first recharge (success, invalid/unknown/inactive/expired/duplicate), and game start/end (insufficient funds, duplicate completion, table/customer concurrency).
- Verify failed financial operations roll back both wallet and ledger/session records; check dashboard and report data against inserted rows.
- Exercise registered, unknown, inactive and duplicate simulated scans; ensure simulation is disabled outside configured development mode.

## Known dependencies and blockers

- XAMPP is installed under `C:\xampp`, but `php` is not on the current PATH. Use `C:\xampp\php\php.exe` for lint if present. MySQL CLI is available; service state and credentials still need inspection.
- No real reader is available. Serial adapter and device-specific formatting cannot be completed or verified without model, interface mode, sample UID output, and SDK/driver requirements.
- Existing Staff screen does not define credentials or a complete authorization model; initial roles must be mapped carefully. The migration can provide a secure owner/staff system but should not pretend existing PIN fields are safe passwords.
- No reset/import path from the existing Supabase/Postgres dataset is requested or specified. Preserving live existing records would require a separate export/import mapping and should not be silently assumed.
