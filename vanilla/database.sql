-- Best Snooker Academy - MySQL schema and demo seed data.
-- Import in phpMyAdmin or run: mysql -u root < vanilla/database.sql

CREATE DATABASE IF NOT EXISTS `snooker_academy`
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `snooker_academy`;

CREATE TABLE IF NOT EXISTS settings (
  id TINYINT UNSIGNED PRIMARY KEY,
  club_name VARCHAR(120) NOT NULL DEFAULT 'Best Snooker Academy',
  billing_mode ENUM('PER_MINUTE','FIXED_SLOT') NOT NULL DEFAULT 'PER_MINUTE',
  per_minute_rate DECIMAL(10,2) NOT NULL DEFAULT 4.00,
  slot_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 60,
  slot_price DECIMAL(10,2) NOT NULL DEFAULT 300.00,
  minimum_charge_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 15,
  rounding_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 5,
  frame_rate DECIMAL(10,2) NOT NULL DEFAULT 60.00,
  frame_payer ENUM('LOSER_PAYS','ALL_PLAYERS_PAY') NOT NULL DEFAULT 'LOSER_PAYS',
  low_balance_alert_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 15,
  receipt_footer VARCHAR(255) NOT NULL DEFAULT 'Thank you for playing at Best Snooker Academy!',
  theme ENUM('dark','light') NOT NULL DEFAULT 'light',
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS loyalty_tiers (
  id VARCHAR(30) PRIMARY KEY,
  name VARCHAR(40) NOT NULL,
  min_lifetime_spend DECIMAL(12,2) NOT NULL DEFAULT 0,
  perks TEXT NOT NULL,
  sort_order SMALLINT NOT NULL DEFAULT 0
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS bonus_rules (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  min_recharge DECIMAL(10,2) NOT NULL,
  bonus_amount DECIMAL(10,2) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  label VARCHAR(100) NOT NULL DEFAULT ''
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS club_tables (
  id VARCHAR(20) PRIMARY KEY,
  number TINYINT UNSIGNED NOT NULL UNIQUE,
  name VARCHAR(60) NOT NULL,
  type VARCHAR(60) NOT NULL DEFAULT 'Full Snooker (12ft)',
  status ENUM('free','playing','reserved','winner_stays','maintenance') NOT NULL DEFAULT 'free',
  player VARCHAR(100) DEFAULT NULL,
  card_uid VARCHAR(40) DEFAULT NULL,
  started_at DATETIME DEFAULT NULL,
  slot_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  rate_per_min DECIMAL(10,2) NOT NULL DEFAULT 4.00,
  frame_rate DECIMAL(10,2) NOT NULL DEFAULT 60.00,
  streak INT UNSIGNED NOT NULL DEFAULT 0,
  balance DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  game_type ENUM('snooker','pool','winner_stays') NOT NULL DEFAULT 'snooker'
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS customers (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  phone VARCHAR(30) NOT NULL DEFAULT '',
  birthday DATE DEFAULT NULL,
  notes TEXT NOT NULL,
  tier VARCHAR(30) NOT NULL DEFAULT 'New',
  segment VARCHAR(30) NOT NULL DEFAULT 'New',
  balance DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  card_uid VARCHAR(40) DEFAULT NULL,
  total_spent DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  visits INT UNSIGNED NOT NULL DEFAULT 0,
  joined_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_visit_at DATETIME DEFAULT NULL,
  KEY idx_customers_name (name),
  KEY idx_customers_phone (phone),
  UNIQUE KEY uq_customer_card_uid (card_uid)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cards (
  uid VARCHAR(40) PRIMARY KEY,
  customer VARCHAR(100) NOT NULL,
  status ENUM('active','blocked','lost','replaced') NOT NULL DEFAULT 'active',
  balance DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  issued_at DATE NOT NULL,
  replaced_by VARCHAR(40) DEFAULT NULL,
  KEY idx_cards_customer (customer)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS wallet_transactions (
  id VARCHAR(40) PRIMARY KEY,
  time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  customer VARCHAR(100) NOT NULL,
  type VARCHAR(30) NOT NULL,
  method VARCHAR(30) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  balance_after DECIMAL(12,2) NOT NULL,
  note VARCHAR(255) NOT NULL DEFAULT '',
  idempotency_key VARCHAR(100) DEFAULT NULL,
  reason VARCHAR(255) DEFAULT NULL,
  UNIQUE KEY uq_wallet_idempotency (idempotency_key),
  KEY idx_wallet_time (time),
  KEY idx_wallet_customer (customer)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sessions (
  id VARCHAR(40) PRIMARY KEY,
  table_name VARCHAR(60) NOT NULL,
  customer_id VARCHAR(36) DEFAULT NULL,
  customer VARCHAR(100) NOT NULL,
  card_uid VARCHAR(40) DEFAULT NULL,
  game_type VARCHAR(40) NOT NULL DEFAULT 'Snooker',
  duration_min INT UNSIGNED NOT NULL DEFAULT 0,
  amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  status ENUM('active','paused','completed') NOT NULL DEFAULT 'active',
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paused_at DATETIME DEFAULT NULL,
  ended_at DATETIME DEFAULT NULL,
  pricing_rate DECIMAL(10,2) NOT NULL DEFAULT 4.00,
  slot_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  KEY idx_sessions_started (started_at),
  KEY idx_sessions_status (status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS frames (
  id VARCHAR(40) PRIMARY KEY,
  table_id VARCHAR(20) NOT NULL,
  champion VARCHAR(100) NOT NULL,
  challenger VARCHAR(100) NOT NULL,
  winner VARCHAR(100) NOT NULL,
  loser VARCHAR(100) NOT NULL,
  amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  streak INT UNSIGNED NOT NULL DEFAULT 1,
  played_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_frames_table_time (table_id, played_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS winner_stays_queue (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  pos INT UNSIGNED NOT NULL,
  name VARCHAR(100) NOT NULL,
  card_uid VARCHAR(40) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_queue_position (pos),
  UNIQUE KEY uq_queue_card_uid (card_uid)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS bookings (
  id VARCHAR(40) PRIMARY KEY,
  table_name VARCHAR(60) NOT NULL,
  customer VARCHAR(100) NOT NULL,
  customer_id VARCHAR(36) DEFAULT NULL,
  time_slot VARCHAR(100) NOT NULL,
  starts_at DATETIME DEFAULT NULL,
  duration_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 60,
  status ENUM('confirmed','seated','cancelled','no_show') NOT NULL DEFAULT 'confirmed',
  mode ENUM('slot','losers') NOT NULL DEFAULT 'slot',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_bookings_start (starts_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS products (
  id VARCHAR(30) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  category VARCHAR(50) NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  stock INT NOT NULL DEFAULT 0,
  available TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS product_sales (
  id VARCHAR(40) PRIMARY KEY,
  product_id VARCHAR(30) NOT NULL,
  product_name VARCHAR(100) NOT NULL,
  session_id VARCHAR(40) DEFAULT NULL,
  customer VARCHAR(100) DEFAULT NULL,
  quantity SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  unit_price DECIMAL(10,2) NOT NULL,
  total DECIMAL(12,2) NOT NULL,
  method ENUM('Cash','UPI','Wallet') NOT NULL DEFAULT 'Cash',
  sold_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_product_sales_time (sold_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS packages (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  hours DECIMAL(6,2) NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS customer_packages (
  id VARCHAR(40) PRIMARY KEY,
  package_id INT UNSIGNED NOT NULL,
  customer VARCHAR(100) NOT NULL,
  hours_remaining DECIMAL(6,2) NOT NULL,
  purchased_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status ENUM('active','used','expired') NOT NULL DEFAULT 'active'
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS staff (
  id VARCHAR(40) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  role VARCHAR(50) NOT NULL,
  status ENUM('active','inactive') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(40) PRIMARY KEY,
  time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actor VARCHAR(100) NOT NULL DEFAULT 'Staff',
  action VARCHAR(150) NOT NULL,
  detail VARCHAR(255) NOT NULL DEFAULT '',
  KEY idx_audit_time (time)
) ENGINE=InnoDB;

INSERT IGNORE INTO settings (id) VALUES (1);

INSERT IGNORE INTO loyalty_tiers (id, name, min_lifetime_spend, perks, sort_order) VALUES
  ('new', 'New', 0, 'Welcome to Best Snooker Academy', 0),
  ('regular', 'Regular', 5000, 'Priority booking', 1),
  ('gold', 'Gold', 10000, 'Canteen discount and priority queue', 2),
  ('vip', 'VIP', 15000, 'Exclusive member benefits', 3);

INSERT IGNORE INTO bonus_rules (id, min_recharge, bonus_amount, active, label) VALUES
  (1, 1000, 100, 1, 'Recharge ₹1,000, get ₹100 bonus'),
  (2, 500, 40, 1, 'Recharge ₹500, get ₹40 bonus');

INSERT IGNORE INTO club_tables
  (id, number, name, type, status, player, card_uid, started_at, rate_per_min, frame_rate, streak, balance, game_type)
VALUES
  ('t1', 1, 'Table 1', 'Full Snooker (12ft)', 'playing', 'Arjun Mehta', 'RFID-1001', DATE_SUB(NOW(), INTERVAL 42 MINUTE), 4.00, 60.00, 0, 620.00, 'snooker'),
  ('t2', 2, 'Table 2', 'Full Snooker (12ft)', 'playing', 'Vikram Rao', 'RFID-1002', DATE_SUB(NOW(), INTERVAL 18 MINUTE), 4.00, 60.00, 0, 140.00, 'snooker'),
  ('t3', 3, 'Table 3', 'Pool / 8-Ball', 'reserved', 'Karthik S', 'RFID-1003', NULL, 3.00, 60.00, 0, 850.00, 'pool'),
  ('t4', 4, 'Table 4', 'Winner Stays', 'winner_stays', 'Rohan Das', 'RFID-1004', DATE_SUB(NOW(), INTERVAL 25 MINUTE), 0.00, 60.00, 3, 1120.00, 'winner_stays'),
  ('t5', 5, 'Table 5', 'Full Snooker (12ft)', 'free', NULL, NULL, NULL, 4.00, 60.00, 0, 0.00, 'snooker');

INSERT IGNORE INTO customers
  (id, name, phone, tier, segment, balance, card_uid, total_spent, visits, notes)
VALUES
  ('c1', 'Arjun Mehta', '+91 98765 43210', 'VIP', 'VIP', 620.00, 'RFID-1001', 14200.00, 38, ''),
  ('c2', 'Vikram Rao', '+91 98765 11223', 'Regular', 'Low balance', 140.00, 'RFID-1002', 5400.00, 15, ''),
  ('c3', 'Karthik S', '+91 98450 22334', 'Gold', 'Regular', 850.00, 'RFID-1003', 9100.00, 24, ''),
  ('c4', 'Rohan Das', '+91 99001 33445', 'VIP', 'VIP', 1120.00, 'RFID-1004', 18500.00, 52, ''),
  ('c5', 'Siddharth Nair', '+91 98111 44556', 'New', 'New', 500.00, 'RFID-1005', 500.00, 1, '');

INSERT IGNORE INTO cards (uid, customer, status, balance, issued_at) VALUES
  ('RFID-1001', 'Arjun Mehta', 'active', 620.00, '2026-10-01'),
  ('RFID-1002', 'Vikram Rao', 'active', 140.00, '2026-10-12'),
  ('RFID-1003', 'Karthik S', 'active', 850.00, '2026-10-18'),
  ('RFID-1004', 'Rohan Das', 'active', 1120.00, '2026-09-20'),
  ('RFID-1005', 'Siddharth Nair', 'active', 500.00, '2026-12-01'),
  ('RFID-1099', 'Blocked Demo', 'blocked', 0.00, '2026-09-01');

INSERT IGNORE INTO wallet_transactions (id, time, customer, type, method, amount, balance_after, note) VALUES
  ('l1', DATE_SUB(NOW(), INTERVAL 15 MINUTE), 'Arjun Mehta', 'topup', 'UPI', 1000.00, 1620.00, 'Counter recharge'),
  ('l2', DATE_SUB(NOW(), INTERVAL 45 MINUTE), 'Rohan Das', 'frame', 'Wallet', -60.00, 1120.00, 'Winner Stays Frame #3'),
  ('l3', DATE_SUB(NOW(), INTERVAL 90 MINUTE), 'Vikram Rao', 'canteen', 'Wallet', -80.00, 140.00, 'Cold Coffee + Water');

INSERT IGNORE INTO sessions (id, table_name, customer_id, customer, card_uid, game_type, duration_min, amount, status, started_at, pricing_rate) VALUES
  ('s1', 'Table 1', 'c1', 'Arjun Mehta', 'RFID-1001', 'Snooker', 42, 168.00, 'active', DATE_SUB(NOW(), INTERVAL 42 MINUTE), 4.00),
  ('s2', 'Table 2', 'c2', 'Vikram Rao', 'RFID-1002', 'Snooker', 18, 72.00, 'active', DATE_SUB(NOW(), INTERVAL 18 MINUTE), 4.00),
  ('s3', 'Table 5', 'c3', 'Karthik S', 'RFID-1003', 'Snooker', 60, 240.00, 'completed', DATE_SUB(NOW(), INTERVAL 180 MINUTE), 4.00);

INSERT IGNORE INTO winner_stays_queue (id, pos, name, card_uid) VALUES
  (1, 1, 'Siddharth Nair', 'RFID-1005'),
  (2, 2, 'Karthik S', 'RFID-1003');

INSERT IGNORE INTO bookings (id, table_name, customer, time_slot, status) VALUES
  ('b1', 'Table 3', 'Karthik S', '19:00 – 20:00', 'confirmed'),
  ('b2', 'Table 1', 'Arjun Mehta', '20:30 – 22:00', 'confirmed');

INSERT IGNORE INTO products (id, name, category, price, stock) VALUES
  ('p1', 'Cold Coffee', 'Beverages', 60.00, 24),
  ('p2', 'Mineral Water (1L)', 'Beverages', 20.00, 48),
  ('p3', 'Masala Maggi', 'Snacks', 50.00, 18),
  ('p4', 'Red Bull', 'Beverages', 125.00, 15);

INSERT IGNORE INTO packages (id, name, hours, price) VALUES
  (1, '10-Hour Pack', 10, 2700),
  (2, '20-Hour Pack', 20, 5000),
  (3, '5-Hour Trial', 5, 1400);

INSERT IGNORE INTO staff (id, name, role, status) VALUES
  ('st1', 'Visagan', 'Owner', 'active'),
  ('st2', 'Manoj', 'Counter Staff', 'active');

INSERT IGNORE INTO audit_logs (id, time, actor, action, detail) VALUES
  ('a1', DATE_SUB(NOW(), INTERVAL 30 MINUTE), 'Visagan', 'Updated Table 1 rate', '₹3.50/min → ₹4.00/min'),
  ('a2', DATE_SUB(NOW(), INTERVAL 120 MINUTE), 'Manoj', 'Issued card RFID-1005', 'Customer: Siddharth Nair');
