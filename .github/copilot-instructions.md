# Copilot instructions

## Project shape

- This repository is a browser-first operations app for a snooker club. The main entry point is `index.html`; it uses the `vanilla/` directory as the HTML base.
- The frontend is native browser JavaScript split into ES modules. There is no npm build, bundler, or framework.
- The backend is PHP JSON endpoints in `vanilla/api/`; they use a shared PDO MySQL connection and issue JSON responses.
- The persistent schema and demo seed data are in `vanilla/database.sql`. The intended database is `snooker_academy` on XAMPP MySQL.
- `vanilla/owner.html` is a separate owner portal. It mounts `vanilla/js/pages/ownerDashboard.js` and does not use `main.js`.

## Local setup and commands

- Start Apache and MySQL in XAMPP, import `vanilla/database.sql` with phpMyAdmin or MySQL, then open `http://localhost/RFID-for-snooker/`.
- Do not open `index.html` directly; API requests use relative `api/...` paths and require Apache/PHP.
- Database defaults are in `vanilla/api/db.php`. Override `SNOOKER_DB_HOST`, `SNOOKER_DB_NAME`, `SNOOKER_DB_USER`, and `SNOOKER_DB_PASS` in the Apache/PHP environment. Never commit a real production password.
- There is no package manifest, build script, lint configuration, or automated test runner.
- With PHP CLI available, check one endpoint file with:
  `php -l vanilla/api/<file>.php`
  Check every PHP file with PowerShell:
  `Get-ChildItem vanilla/api -Filter *.php | ForEach-Object { php -l $_.FullName }`
- XAMPP's common PHP CLI is `C:\xampp\php\php.exe`; use that executable if `php` is not on `PATH`.
- For API smoke checks while XAMPP is running:
  - `curl http://localhost/RFID-for-snooker/vanilla/api/admin.php?type=health`
  - `curl http://localhost/RFID-for-snooker/vanilla/api/tables.php`
  Treat `curl` or PHP syntax checks as the available smoke checks; there is no single-test command because no test framework is configured.

## Frontend architecture

- `index.html` loads `vanilla/js/main.js`. `main.js` owns the hash routes, sidebar/topbar, global keyboard shortcuts, theme state, RFID scan handling, and page error rendering.
- Route modules live in `vanilla/js/pages/` and export an async `render<Feature>(container)` function. Add a route in `main.js`'s `ROUTES` array when a new page needs main-app navigation.
- `vanilla/js/data.js` is the API client: use `apiGet()` and `apiPost()` rather than direct `fetch()` in pages.
- API URLs in the frontend are relative to `index.html` and normally end with `api/<endpoint>.php`.
- Shared browser behavior belongs in `vanilla/js/utils.js`, including HTML escaping, rupee formatting, duration/date formatting, CSV export, toast feedback, and sound cues.
- Brand values and storage keys are centralized in `vanilla/js/config.js`.
- `vanilla/js/scanListener.js` captures keyboard-emulating RFID readers globally. Ignore input, textarea, and select targets.
- `vanilla/js/tapModal.js` is the simulated/manual RFID tap path. RFID UIDs are normalized to uppercase by API and UI code.
- Theme choice is persisted through `BRAND.themeStorageKey` in localStorage. Preserve this mechanism for both `index.html` and `owner.html`.
- Page modules rebuild container HTML on render and attach listeners after rendering. Re-render or re-fetch after mutations instead of maintaining a second in-memory source of truth.
- User-facing data inserted into HTML must be escaped with `escapeHtml()`. Use `showToast()` for mutation success and errors.

## Backend architecture

- Every endpoint includes `vanilla/api/db.php`, which establishes PDO, JSON headers, global exception handling, JSON body parsing, method checks, ID generation, wallet transactions, and audit helpers.
- GET/POST behavior and read/write action dispatch are usually implemented inside one PHP file (for example `tables.php`, `admin.php`, and `sessions.php`). `action` is the POST discriminator used by many endpoints.
- GET endpoints return arrays or objects directly with `jsonResponse()`. POST endpoints return small `ok`, balance, or mutation result objects.
- Validate all numeric, enum, and string inputs before SQL. API failures use HTTP 400/404/409/405 or 500 plus a JSON `error` field; do not return success-shaped fallback data.
- Use prepared PDO statements for all SQL. Keep SQL as MySQL 5.7+/XAMPP-compatible syntax.
- Mutations that change customer balance, cards, sessions, tables, sales, or ledger entries must use `$pdo->beginTransaction()`, validate and lock relevant rows with `FOR UPDATE`, then commit or roll back explicitly.
- Use `recordWalletTransaction()` for wallet ledger entries and `recordAudit()` for audit-log entries. Include an idempotency key for repeatable wallet operations where duplicate retries are possible.
- `wallet_transactions`, `cards.balance`, `customers.balance`, and table/session state must remain consistent. Update each affected balance and ledger row in the same transaction.
- Data is stored in rupees as decimal values; do not introduce paise conversion into API payloads or database calculations. `formatMoney()` is rupee presentation logic.
- IDs use `makeId('<prefix>')` via `db.php`. Follow the existing prefix style and do not switch to database-generated IDs for records that currently use application IDs.

## Main domain conventions

- `club_tables` represents the live floor. `sessions` stores active/paused/completed play. Table and session records may contain paired state and must be updated together.
- Per-minute, fixed-slot, and minimum/rounding billing rules come from `settings`. Prepaid slot starts debit the wallet at start; per-minute sessions calculate and debit when stopped.
- RFID cards link customers and wallet balances. Only active cards can start sessions, and a card cannot have more than one active/paused session.
- Canteen sales update stock and may optionally attach to an active session. Canteen and wallet payment logic should remain part of the transaction.
- The schema is the source of truth for field names and enum values. Before changing a response field or database column, update the SQL schema, affected API endpoints, and page consumers together.

