<?php
declare(strict_types=1);
session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax', 'secure' => !empty($_SERVER['HTTPS'])]);
if (session_status() !== PHP_SESSION_ACTIVE) session_start();
$dbHost = getenv('SNOOKER_DB_HOST') ?: '127.0.0.1';
$dbName = getenv('SNOOKER_DB_NAME') ?: 'snooker_academy';
$dbUser = getenv('SNOOKER_DB_USER') ?: 'root';
$dbPass = getenv('SNOOKER_DB_PASS') ?: '';
$pdo = new PDO("mysql:host=$dbHost;dbname=$dbName;charset=utf8mb4", $dbUser, $dbPass, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false]);
