# Best Snooker Academy

Best Snooker Academy is a snooker-club operations app for prepaid RFID wallets, live table sessions, reservations, customer records and canteen sales.

## Technology

- HTML and CSS for the interface
- Browser JavaScript ES modules for navigation and interactions
- PHP JSON endpoints for application and database operations
- MySQL with PDO for persistent data

There is no Node.js build step or external database service. Run the app through Apache/PHP; opening `index.html` directly as a file will not connect to the API.

## Run locally with XAMPP

1. Start Apache and MySQL in the XAMPP Control Panel.
2. Import [`vanilla/database.sql`](./vanilla/database.sql) in phpMyAdmin. It creates the `snooker_academy` database, tables and demo seed data.
3. If your local MySQL credentials differ from the XAMPP defaults, set `SNOOKER_DB_HOST`, `SNOOKER_DB_NAME`, `SNOOKER_DB_USER` and `SNOOKER_DB_PASS` in the PHP/Apache environment.
4. Open `http://localhost/RFID-for-snooker/`.

The default local database configuration is in [`vanilla/api/db.php`](./vanilla/api/db.php). Do not commit production credentials.

## Features

- **Live Floor** — table status, elapsed timers, active player and session start/stop by RFID card.
- **Counter** — create customers, issue cards and recharge wallets using Cash or UPI.
- **Customers** — searchable customer records, customer profiles, wallet/session timelines, loyalty segments and marketing lists for birthdays, win-backs and top spenders.
- **RFID Cards** — issue, block, unblock and replace cards.
- **Wallet & Ledger** — transaction history, CSV export and reasoned owner balance adjustments.
- **Sessions** — session history and billing details.
- **Winner Stays** — champion, challenger queue, frame recording and wallet settlement.
- **Bookings** — table reservations with day/week views, prepaid slots and overlap checks.
- **Canteen** — catalogue sales with stock control, Cash, UPI or wallet payment, and optional active-session association.
- **Analytics** — session revenue, peak-hours heatmap, top-ups vs usage, payment mix, wallet liability, table utilization and daily-close CSV.
- **Staff, Audit Log and Settings** — staff list, audit history, configurable rates, billing rules and table settings.
- **RFID reader support** — keyboard-emulating USB readers and the simulated tap flow.

All wallet operations are committed by PHP/MySQL transactions. Database errors are returned to the interface rather than replaced with browser-only demo data.
