<?php
require_once __DIR__ . '/db.php';

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $stmt = $pdo->query('SELECT id, table_name AS `table`, customer, time_slot AS `time`, status FROM bookings ORDER BY id DESC');
    echo json_encode($stmt->fetchAll());
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $body = getJsonBody();
    $id = 'b' . time();
    $table = $body['table'] ?? 'Table 5';
    $customer = $body['customer'] ?? 'Walk-in';
    $time = $body['time'] ?? '21:00 – 22:00';
    $stmt = $pdo->prepare("INSERT INTO bookings (id, table_name, customer, time_slot, status) VALUES (?, ?, ?, ?, 'confirmed')");
    $stmt->execute([$id, $table, $customer, $time]);
    echo json_encode(['ok' => true, 'id' => $id]);
    exit;
}
