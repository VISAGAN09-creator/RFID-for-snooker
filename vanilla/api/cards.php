<?php
require_once __DIR__ . '/db.php';

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $stmt = $pdo->query('SELECT * FROM cards ORDER BY issued_at DESC');
    echo json_encode($stmt->fetchAll());
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $body = getJsonBody();
    $uid = $body['uid'] ?? '';
    $status = $body['status'] ?? 'active';
    $stmt = $pdo->prepare('UPDATE cards SET status = ? WHERE uid = ?');
    $stmt->execute([$status, $uid]);
    echo json_encode(['ok' => true]);
    exit;
}
