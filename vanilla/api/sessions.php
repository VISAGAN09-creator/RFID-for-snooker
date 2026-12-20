<?php
require_once __DIR__ . '/db.php';

$stmt = $pdo->query('SELECT id, table_name AS `table`, customer, game_type, duration_min, amount, status, started_at FROM sessions ORDER BY started_at DESC LIMIT 200');
echo json_encode($stmt->fetchAll());
