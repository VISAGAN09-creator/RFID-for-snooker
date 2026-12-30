<?php
require_once __DIR__ . '/db.php';

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $staffList = $pdo->query("SELECT id, name, role FROM staff WHERE status = 'active' ORDER BY name ASC")->fetchAll();
    jsonResponse([
        'authenticated' => !empty($_SESSION['staff_user']),
        'user' => $_SESSION['staff_user'] ?? null,
        'staff' => $staffList,
    ]);
}

requireMethod('POST');
$body = getJsonBody();
$action = trim($body['action'] ?? 'login');

if ($action === 'logout') {
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'], $params['secure'], $params['httponly']);
    }
    session_destroy();
    jsonResponse(['ok' => true, 'authenticated' => false]);
}

$staffId = trim($body['staff_id'] ?? '');
$pin = trim($body['pin'] ?? '');
$expectedPin = getenv('SNOOKER_AUTH_PIN') !== false ? getenv('SNOOKER_AUTH_PIN') : '1234';

if ($staffId === '' || $pin === '') {
    jsonResponse(['error' => 'Select a staff member and enter the PIN.'], 400);
}

$stmt = $pdo->prepare("SELECT id, name, role FROM staff WHERE id = ? AND status = 'active'");
$stmt->execute([$staffId]);
$staff = $stmt->fetch();

if (!$staff) {
    jsonResponse(['error' => 'Staff member not found or inactive.'], 404);
}

if (!hash_equals($expectedPin, $pin)) {
    jsonResponse(['error' => 'Invalid PIN.'], 401);
}

session_regenerate_id(true);
$_SESSION['staff_user'] = [
    'id' => $staff['id'],
    'name' => $staff['name'],
    'role' => $staff['role'],
];

recordAudit($pdo, 'Staff login', $staff['name'] . ' (' . $staff['role'] . ')');
jsonResponse(['ok' => true, 'authenticated' => true, 'user' => $_SESSION['staff_user']]);
