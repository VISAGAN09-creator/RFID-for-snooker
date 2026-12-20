<?php
require_once __DIR__ . '/db.php';

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $table = $pdo->query("SELECT * FROM club_tables WHERE game_type = 'winner_stays' LIMIT 1")->fetch();
    $queue = $pdo->query('SELECT pos, name, card_uid FROM winner_stays_queue ORDER BY pos ASC')->fetchAll();
    echo json_encode(['table' => $table, 'queue' => $queue]);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $pdo->exec("UPDATE club_tables SET streak = streak + 1 WHERE game_type = 'winner_stays'");
    echo json_encode(['ok' => true]);
    exit;
}
