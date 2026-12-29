# Best Snooker Academy

## Current migration status

The repository contains the original React/Supabase prototype and an initial PHP/MySQL XAMPP implementation. PHP supports administrator setup/login, customer registration/listing, unassigned card registration/status, card lookup, transactional card-first recharge, and staff-managed game sessions. The remaining prototype workflows are inventoried in `docs/FEATURE_INVENTORY.md`; this is not yet a complete replacement application.

## Local XAMPP setup

1. Copy the repository to `C:\xampp\htdocs\snooker-academy`.
2. Start Apache and MySQL from the XAMPP Control Panel.
3. Open phpMyAdmin at `http://localhost/phpmyadmin/`, choose **Import**, and import `database/schema.sql`, followed by `database/seed.sql`.
4. Open `http://localhost/snooker-academy/public/setup.php` and create the first owner account. Use a unique password with at least 12 characters. Setup is disabled once an administrator exists.
5. Sign in at `http://localhost/snooker-academy/public/`.

XAMPP's default local MySQL account is `root` with a blank password. For a different setup, set `SNOOKER_DB_HOST`, `SNOOKER_DB_NAME`, `SNOOKER_DB_USER`, and `SNOOKER_DB_PASS` in Apache's environment before starting it. Do not commit database credentials.

## Development RFID simulation

Set `SNOOKER_DEV_RFID=1` in the Apache environment and restart Apache to enable the simulation adapter. Use a registered card UID. Without a registered card, lookup correctly rejects it. Simulation is disabled by default; no real reader integration has been tested. See `docs/RFID_HARDWARE_INTEGRATION.md`.

## Current limits

The PHP shell currently implements authentication and card-first recharge; the other navigation destinations are not yet migrated. The frontend is not yet at full visual parity, and the current MySQL schema does not yet cover all 19 domains in the Supabase prototype. Do not use this scaffold for live customer balances until the remaining workflows and financial test matrix are complete.

## Project references

- [UI/UX audit](docs/UI_UX_AUDIT.md)
- [Feature inventory](docs/FEATURE_INVENTORY.md)
- [Migration plan](docs/MIGRATION_PLAN.md)
- [Implementation report](docs/IMPLEMENTATION_REPORT.md)
