<?php
header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    header('Allow: GET, POST, OPTIONS');
    exit(0);
}

$DB_HOST = getenv('SNOOKER_DB_HOST') ?: 'localhost';
$DB_NAME = getenv('SNOOKER_DB_NAME') ?: 'snooker_academy';
$DB_USER = getenv('SNOOKER_DB_USER') ?: 'root';
$DB_PASS = getenv('SNOOKER_DB_PASS') ?: 'visagan2624';
$DB_PORT = getenv('SNOOKER_DB_PORT') ?: '3307';


try {
    $pdo = new PDO(
        "mysql:host=$DB_HOST;dbname=$DB_NAME;charset=utf8mb4",
        $DB_USER,
        $DB_PASS,
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]
    );
} catch (PDOException $e) {
    http_response_code(500);
    error_log('Snooker database connection failed: ' . $e->getMessage());
    echo json_encode(['error' => 'Database connection failed. Check the PHP database configuration.']);
    exit;
}

set_exception_handler(function ($exception) {
    error_log('Snooker API error: ' . $exception->getMessage());
    if (!headers_sent()) {
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
    }
    echo json_encode(['error' => 'The request could not be completed.']);
    exit;
});

function getJsonBody()
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }

    $body = json_decode($raw, true);
    if (!is_array($body) || json_last_error() !== JSON_ERROR_NONE) {
        http_response_code(400);
        echo json_encode(['error' => 'Request body must be valid JSON.']);
        exit;
    }
    return $body;
}

function jsonResponse($data, $status = 200)
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function requireMethod($method)
{
    if ($_SERVER['REQUEST_METHOD'] !== $method) {
        header('Allow: ' . $method . ', OPTIONS');
        jsonResponse(['error' => 'Method not allowed.'], 405);
    }
}

function makeId($prefix)
{
    return $prefix . bin2hex(random_bytes(10));
}

function recordWalletTransaction($pdo, $customer, $type, $method, $amount, $balance, $note, $idempotencyKey = null)
{
    $stmt = $pdo->prepare(
        'INSERT INTO wallet_transactions
          (id, customer, type, method, amount, balance_after, note, idempotency_key)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([
        makeId('l'),
        $customer,
        $type,
        $method,
        $amount,
        $balance,
        $note,
        $idempotencyKey,
    ]);
}

function recordAudit($pdo, $action, $detail, $actor = null)
{
    if ($actor === null) {
        if (session_status() === PHP_SESSION_NONE) {
            session_start();
        }
        $actor = $_SESSION['staff_user']['name'] ?? 'Staff';
    }
    $stmt = $pdo->prepare(
        'INSERT INTO audit_logs (id, actor, action, detail) VALUES (?, ?, ?, ?)'
    );
    $stmt->execute([makeId('a'), $actor, $action, $detail]);
}

function requireAuth($requiredRole = null)
{
    if (session_status() === PHP_SESSION_NONE) {
        session_start();
    }
    $user = $_SESSION['staff_user'] ?? null;
    if (!$user) {
        jsonResponse(['error' => 'Authentication required. Please log in.'], 401);
    }
    if ($requiredRole !== null && strcasecmp($user['role'] ?? '', $requiredRole) !== 0) {
        jsonResponse(['error' => 'Insufficient permissions for this action.'], 403);
    }
    return $user;
}
