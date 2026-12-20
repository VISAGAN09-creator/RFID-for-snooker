<?php
require_once __DIR__ . '/db.php';

$type = $_GET['type'] ?? 'staff';
if ($type === 'audit') {
    $stmt = $pdo->query('SELECT * FROM audit_logs ORDER BY time DESC LIMIT 100');
    echo json_encode($stmt->fetchAll());
    exit;
}

$stmt = $pdo->query('SELECT * FROM staff ORDER BY name ASC');
echo json_encode($stmt->fetchAll());
