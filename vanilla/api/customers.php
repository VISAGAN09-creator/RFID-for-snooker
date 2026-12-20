<?php
require_once __DIR__ . '/db.php';

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $stmt = $pdo->query('SELECT * FROM customers ORDER BY created_at DESC');
    echo json_encode($stmt->fetchAll());
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $body = getJsonBody();
    $name = trim($body['name'] ?? '');
    $phone = trim($body['phone'] ?? '—');
    $uid = strtoupper(trim($body['card_uid'] ?? ''));
    $bal = floatval($body['balance'] ?? 0);

    if (!$name || !$uid) {
        http_response_code(400);
        echo json_encode(['error' => 'Name and Card UID are required']);
        exit;
    }

    $id = 'c' . time();
    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare("INSERT INTO customers (id, name, phone, tier, segment, balance, card_uid, total_spent, visits) VALUES (?, ?, ?, 'New', 'New', ?, ?, 0, 1)");
        $stmt->execute([$id, $name, $phone, $bal, $uid]);

        $stmt2 = $pdo->prepare("INSERT INTO cards (uid, customer, status, balance, issued_at) VALUES (?, ?, 'active', ?, CURDATE())");
        $stmt2->execute([$uid, $name, $bal]);

        $pdo->commit();
        echo json_encode(['ok' => true, 'id' => $id]);
    } catch (Exception $e) {
        $pdo->rollBack();
        http_response_code(500);
        echo json_encode(['error' => $e->getMessage()]);
    }
    exit;
}
