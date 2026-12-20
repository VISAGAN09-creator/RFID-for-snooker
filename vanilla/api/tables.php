<?php
require_once __DIR__ . '/db.php';

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $stmt = $pdo->query('SELECT * FROM club_tables ORDER BY id ASC');
    echo json_encode($stmt->fetchAll());
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $body = getJsonBody();
    $action = $body['action'] ?? '';
    $id = $body['id'] ?? '';

    if ($action === 'start' && $id) {
        $player = $body['player'] ?? 'Walk-in Player';
        $stmt = $pdo->prepare("UPDATE club_tables SET status = 'playing', player = ?, started_at = NOW(), balance = 500 WHERE id = ?");
        $stmt->execute([$player, $id]);
        echo json_encode(['ok' => true]);
        exit;
    }

    if ($action === 'stop' && $id) {
        $stmt = $pdo->prepare("UPDATE club_tables SET status = 'free', player = NULL, started_at = NULL WHERE id = ?");
        $stmt->execute([$id]);
        echo json_encode(['ok' => true]);
        exit;
    }
}

http_response_code(400);
echo json_encode(['error' => 'Invalid request']);
