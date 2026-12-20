<?php
require_once __DIR__ . '/db.php';

$stmt = $pdo->query('SELECT * FROM wallet_transactions ORDER BY time DESC LIMIT 200');
echo json_encode($stmt->fetchAll());
