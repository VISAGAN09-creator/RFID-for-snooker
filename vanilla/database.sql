-- Best Snooker Academy - MySQL Database Schema & Seed Data
-- Import this file in phpMyAdmin into database: snooker_academy

CREATE DATABASE IF NOT EXISTS `snooker_academy` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `snooker_academy`;

-- 1. club_tables
CREATE TABLE IF NOT EXISTS `club_tables` (
  `id` VARCHAR(20) PRIMARY KEY,
  `name` VARCHAR(60) NOT NULL,
  `type` VARCHAR(60) NOT NULL,
  `status` ENUM('free','playing','reserved','winner_stays') NOT NULL DEFAULT 'free',
  `player` VARCHAR(100) DEFAULT NULL,
  `card_uid` VARCHAR(40) DEFAULT NULL,
  `started_at` DATETIME DEFAULT NULL,
  `rate_per_min` DECIMAL(10,2) NOT NULL DEFAULT 4.00,
  `frame_rate` DECIMAL(10,2) NOT NULL DEFAULT 60.00,
  `streak` INT NOT NULL DEFAULT 0,
  `balance` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `game_type` ENUM('snooker','pool','winner_stays') NOT NULL DEFAULT 'snooker'
);

-- 2. customers
CREATE TABLE IF NOT EXISTS `customers` (
  `id` VARCHAR(30) PRIMARY KEY,
  `name` VARCHAR(100) NOT NULL,
  `phone` VARCHAR(30) NOT NULL DEFAULT '',
  `tier` VARCHAR(30) NOT NULL DEFAULT 'New',
  `segment` VARCHAR(30) NOT NULL DEFAULT 'New',
  `balance` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `card_uid` VARCHAR(40) NOT NULL,
  `total_spent` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `visits` INT NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. cards
CREATE TABLE IF NOT EXISTS `cards` (
  `uid` VARCHAR(40) PRIMARY KEY,
  `customer` VARCHAR(100) NOT NULL,
  `status` ENUM('active','blocked') NOT NULL DEFAULT 'active',
  `balance` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `issued_at` DATE NOT NULL
);

-- 4. wallet_transactions
CREATE TABLE IF NOT EXISTS `wallet_transactions` (
  `id` VARCHAR(30) PRIMARY KEY,
  `time` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `customer` VARCHAR(100) NOT NULL,
  `type` VARCHAR(30) NOT NULL,
  `method` VARCHAR(30) NOT NULL,
  `amount` DECIMAL(10,2) NOT NULL,
  `balance_after` DECIMAL(10,2) NOT NULL,
  `note` VARCHAR(255) DEFAULT ''
);

-- 5. sessions
CREATE TABLE IF NOT EXISTS `sessions` (
  `id` VARCHAR(30) PRIMARY KEY,
  `table_name` VARCHAR(60) NOT NULL,
  `customer` VARCHAR(100) NOT NULL,
  `game_type` VARCHAR(40) NOT NULL,
  `duration_min` INT NOT NULL DEFAULT 0,
  `amount` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `status` ENUM('active','completed') NOT NULL DEFAULT 'active',
  `started_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 6. winner_stays_queue
CREATE TABLE IF NOT EXISTS `winner_stays_queue` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `pos` INT NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `card_uid` VARCHAR(40) NOT NULL
);

-- 7. bookings
CREATE TABLE IF NOT EXISTS `bookings` (
  `id` VARCHAR(30) PRIMARY KEY,
  `table_name` VARCHAR(60) NOT NULL,
  `customer` VARCHAR(100) NOT NULL,
  `time_slot` VARCHAR(60) NOT NULL,
  `status` VARCHAR(30) NOT NULL DEFAULT 'confirmed'
);

-- 8. products (Canteen)
CREATE TABLE IF NOT EXISTS `products` (
  `id` VARCHAR(30) PRIMARY KEY,
  `name` VARCHAR(100) NOT NULL,
  `category` VARCHAR(50) NOT NULL,
  `price` DECIMAL(10,2) NOT NULL,
  `stock` INT NOT NULL DEFAULT 0
);

-- 9. staff
CREATE TABLE IF NOT EXISTS `staff` (
  `id` VARCHAR(30) PRIMARY KEY,
  `name` VARCHAR(100) NOT NULL,
  `role` VARCHAR(50) NOT NULL,
  `status` VARCHAR(20) NOT NULL DEFAULT 'active'
);

-- 10. audit_logs
CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` VARCHAR(30) PRIMARY KEY,
  `time` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `actor` VARCHAR(100) NOT NULL,
  `action` VARCHAR(150) NOT NULL,
  `detail` VARCHAR(255) DEFAULT ''
);

-- Seed Data
INSERT INTO `club_tables` (`id`,`name`,`type`,`status`,`player`,`card_uid`,`started_at`,`rate_per_min`,`frame_rate`,`streak`,`balance`,`game_type`) VALUES
('t1','Table 1','Full Snooker (12ft)','playing','Arjun Mehta','RFID-1001',DATE_SUB(NOW(), INTERVAL 42 MINUTE),4.00,60.00,0,620.00,'snooker'),
('t2','Table 2','Full Snooker (12ft)','playing','Vikram Rao','RFID-1002',DATE_SUB(NOW(), INTERVAL 18 MINUTE),4.00,60.00,0,140.00,'snooker'),
('t3','Table 3','Pool / 8-Ball','reserved','Karthik S','RFID-1003',NULL,3.00,60.00,0,850.00,'pool'),
('t4','Table 4','Winner Stays','winner_stays','Rohan Das','RFID-1004',DATE_SUB(NOW(), INTERVAL 25 MINUTE),0.00,60.00,3,1120.00,'winner_stays'),
('t5','Table 5','Full Snooker (12ft)','free',NULL,NULL,NULL,4.00,60.00,0,0.00,'snooker');

INSERT INTO `customers` (`id`,`name`,`phone`,`tier`,`segment`,`balance`,`card_uid`,`total_spent`,`visits`) VALUES
('c1','Arjun Mehta','+91 98765 43210','VIP','VIP',620.00,'RFID-1001',14200.00,38),
('c2','Vikram Rao','+91 98765 11223','Regular','Low balance',140.00,'RFID-1002',5400.00,15),
('c3','Karthik S','+91 98450 22334','Gold','Regular',850.00,'RFID-1003',9100.00,24),
('c4','Rohan Das','+91 99001 33445','VIP','VIP',1120.00,'RFID-1004',18500.00,52),
('c5','Siddharth Nair','+91 98111 44556','New','New',500.00,'RFID-1005',500.00,1);

INSERT INTO `cards` (`uid`,`customer`,`status`,`balance`,`issued_at`) VALUES
('RFID-1001','Arjun Mehta','active',620.00,'2026-10-01'),
('RFID-1002','Vikram Rao','active',140.00,'2026-10-12'),
('RFID-1003','Karthik S','active',850.00,'2026-10-18'),
('RFID-1004','Rohan Das','active',1120.00,'2026-09-20'),
('RFID-1099','Blocked Demo','blocked',0.00,'2026-09-01');

INSERT INTO `wallet_transactions` (`id`,`time`,`customer`,`type`,`method`,`amount`,`balance_after`,`note`) VALUES
('l1',DATE_SUB(NOW(), INTERVAL 15 MINUTE),'Arjun Mehta','topup','UPI',1000.00,1620.00,'Counter recharge'),
('l2',DATE_SUB(NOW(), INTERVAL 45 MINUTE),'Rohan Das','frame','Wallet',-60.00,1120.00,'Winner Stays Frame #3'),
('l3',DATE_SUB(NOW(), INTERVAL 90 MINUTE),'Vikram Rao','canteen','Wallet',-80.00,140.00,'Cold Coffee + Water');

INSERT INTO `sessions` (`id`,`table_name`,`customer`,`game_type`,`duration_min`,`amount`,`status`,`started_at`) VALUES
('s1','Table 1','Arjun Mehta','Snooker',42,168.00,'active',DATE_SUB(NOW(), INTERVAL 42 MINUTE)),
('s2','Table 2','Vikram Rao','Snooker',18,72.00,'active',DATE_SUB(NOW(), INTERVAL 18 MINUTE)),
('s3','Table 5','Karthik S','Snooker',60,240.00,'completed',DATE_SUB(NOW(), INTERVAL 180 MINUTE));

INSERT INTO `winner_stays_queue` (`pos`,`name`,`card_uid`) VALUES
(1,'Siddharth Nair','RFID-1005'),
(2,'Karthik S','RFID-1003');

INSERT INTO `bookings` (`id`,`table_name`,`customer`,`time_slot`,`status`) VALUES
('b1','Table 3','Karthik S','19:00 – 20:00','confirmed'),
('b2','Table 1','Arjun Mehta','20:30 – 22:00','confirmed');

INSERT INTO `products` (`id`,`name`,`category`,`price`,`stock`) VALUES
('p1','Cold Coffee','Beverages',60.00,24),
('p2','Mineral Water (1L)','Beverages',20.00,48),
('p3','Masala Maggi','Snacks',50.00,18),
('p4','Red Bull','Beverages',125.00,15);

INSERT INTO `staff` (`id`,`name`,`role`,`status`) VALUES
('st1','Visagan','Owner','active'),
('st2','Manoj','Counter Staff','active');

INSERT INTO `audit_logs` (`id`,`time`,`actor`,`action`,`detail`) VALUES
('a1',DATE_SUB(NOW(), INTERVAL 30 MINUTE),'Visagan','Updated Table 1 rate','₹3.50/min → ₹4.00/min'),
('a2',DATE_SUB(NOW(), INTERVAL 120 MINUTE),'Manoj','Issued card RFID-1005','Customer: Siddharth Nair');
