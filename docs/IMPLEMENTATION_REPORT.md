# Implementation Report

## Status

This checkout now contains the audit deliverables and an initial XAMPP/PHP core, but it is **not yet a complete migration**. The existing React app remains in the repository; the PHP frontend currently renders a shared shell and card-first recharge path. Several prototype routes are navigation placeholders.

## Implemented

- Repository UI/UX audit, feature inventory, and migration plan based on the checked-in routes, components, API, tests, README, and SQL migrations.
- MySQL schema for administrator accounts, customers, RFID cards, wallets, append-only wallet transactions, tables, sessions, settings, and audit log.
- PDO connection configuration, secure password hashing in first-owner setup, session login/logout, session regeneration, CSRF token checking, escaped login page text, and prepared SQL.
- RFID lookup endpoint for active linked cards. Development simulation is opt-in via `SNOOKER_DEV_RFID=1` and uses the same lookup event/API.
- Recharge requires an unexpired server-session card scan, locks the matching card/wallet row, validates amount/payment/key, and commits wallet update plus immutable ledger row in one transaction. Idempotency key prevents repeat submissions.
- Basic customer creation/list/search and unassigned RFID card registration/status controls; registration creates the required wallet in the same transaction. Dashboard totals use MySQL queries.
- Central-reader game authorization and staff-started/ended sessions. Starting locks the table and wallet, verifies active card/minimum balance/customer/table availability, and captures the hourly rate. Ending calculates rounded minutes from the server clock and atomically closes the session, releases the table, and writes the wallet deduction.
- XAMPP-oriented starter shell, stylesheet, JavaScript RFID adapter, database seed/settings and 5 default snooker tables.

## Database objects

`admin_users`, `customers`, `rfid_cards`, `wallets`, `wallet_transactions`, `snooker_tables`, `game_sessions`, `system_settings`, and `audit_logs` are defined in `database/schema.sql`. The seed currently adds settings and tables; setup page creates the first owner with a password chosen during setup, avoiding a shipped default password.

## API actions currently present

- `login`: username/password verification and session creation.
- `lookup`: active card/customer/wallet lookup and two-minute scan authorization.
- `recharge`: guarded, idempotent recharge transaction.
- `customers`, `create_customer`, `cards`, `issue_card`, `card_status`: basic directory operations.
- `tables`, `sessions`, `game_start`, `game_end`: table/session views and game lifecycle.

## Not yet implemented

- Most Vanilla pages and operations: customer edit/profile/history, card assignment/replacement, ledger/refunds/adjustments, Winner Stays, bookings, canteen, packages, analytics/reports, settings management, and real staff role enforcement. No existing Supabase data export/import was performed.
- Full visual parity with the 14-route React prototype has not been completed. Local fonts, icon set, chart rendering, mobile drawer, command palette, table map, and detailed page components still need porting.
- The requested comprehensive financial/RFID concurrency test matrix and browser visual checks are still outstanding.

## Verification and limitations

All PHP files pass `C:\xampp\php\php.exe -l`. MySQL is installed, but this work has not imported the schema into a database or exercised workflows against it. Physical RFID behavior cannot be verified until the reader is selected. The current session page follows the requested hourly pricing model; the original prototype's per-minute/fixed-slot settings have not been ported yet.
