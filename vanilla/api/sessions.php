<?php
require_once __DIR__ . '/db.php';

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $stmt = $pdo->query(
        "SELECT id, table_name AS `table`, customer, card_uid, game_type, pricing_rate, slot_minutes,
                CASE WHEN status = 'active' THEN GREATEST(duration_min, TIMESTAMPDIFF(MINUTE, started_at, NOW()))
                     WHEN status = 'paused' THEN GREATEST(duration_min, TIMESTAMPDIFF(MINUTE, started_at, paused_at))
                     ELSE duration_min END AS duration_min,
                amount, status, started_at, ended_at, paused_at
         FROM sessions ORDER BY started_at DESC LIMIT 300"
    );
    jsonResponse($stmt->fetchAll());
}

requireMethod('POST');
$body = getJsonBody();
$action = trim($body['action'] ?? '');
$sessionId = trim($body['session_id'] ?? '');
if ($sessionId === '') {
    jsonResponse(['error' => 'A session id is required.'], 400);
}

$pdo->beginTransaction();
$stmt = $pdo->prepare('SELECT * FROM sessions WHERE id = ? FOR UPDATE');
$stmt->execute([$sessionId]);
$session = $stmt->fetch();
if (!$session) {
    $pdo->rollBack();
    jsonResponse(['error' => 'Session not found.'], 404);
}

if ($action === 'pause') {
    if ($session['status'] !== 'active') {
        $pdo->rollBack();
        jsonResponse(['error' => 'Only an active session can be paused.'], 409);
    }
    $pdo->prepare("UPDATE sessions SET status = 'paused', paused_at = NOW() WHERE id = ?")
        ->execute([$sessionId]);
    recordAudit($pdo, 'Paused table session', $session['table_name'] . ': ' . $session['customer']);
    $pdo->commit();
    jsonResponse(['ok' => true]);
}

if ($action === 'resume') {
    if ($session['status'] !== 'paused' || !$session['paused_at']) {
        $pdo->rollBack();
        jsonResponse(['error' => 'Only a paused session can be resumed.'], 409);
    }
    $pdo->prepare(
        'UPDATE club_tables SET started_at = DATE_ADD(started_at, INTERVAL TIMESTAMPDIFF(SECOND,
          (SELECT paused_at FROM sessions WHERE id = ?), NOW()) SECOND)
         WHERE name = ?'
    )->execute([$sessionId, $session['table_name']]);
    $pdo->prepare(
        "UPDATE sessions SET started_at = DATE_ADD(started_at, INTERVAL TIMESTAMPDIFF(SECOND, paused_at, NOW()) SECOND),
          status = 'active', paused_at = NULL WHERE id = ?"
    )->execute([$sessionId]);
    recordAudit($pdo, 'Resumed table session', $session['table_name'] . ': ' . $session['customer']);
    $pdo->commit();
    jsonResponse(['ok' => true]);
}

if ($action === 'extend') {
    if ($session['status'] !== 'active' || (int) $session['slot_minutes'] <= 0 || !$session['customer_id']) {
        $pdo->rollBack();
        jsonResponse(['error' => 'Only an active prepaid-slot session can be extended.'], 409);
    }
    $settings = $pdo->query('SELECT slot_minutes, slot_price FROM settings WHERE id = 1')->fetch();
    $customerStmt = $pdo->prepare('SELECT id, name, balance, card_uid FROM customers WHERE id = ? FOR UPDATE');
    $customerStmt->execute([$session['customer_id']]);
    $customer = $customerStmt->fetch();
    if (!$customer) {
        $pdo->rollBack();
        jsonResponse(['error' => 'Session customer no longer exists.'], 409);
    }
    $price = (float) $settings['slot_price'];
    if ((float) $customer['balance'] < $price) {
        $pdo->rollBack();
        jsonResponse(['error' => 'Insufficient balance to extend the slot.'], 409);
    }
    $balance = round((float) $customer['balance'] - $price, 2);
    $minutes = (int) $settings['slot_minutes'];
    $pdo->prepare('UPDATE customers SET balance = ?, total_spent = total_spent + ? WHERE id = ?')
        ->execute([$balance, $price, $customer['id']]);
    if ($customer['card_uid']) {
        $pdo->prepare('UPDATE cards SET balance = ? WHERE uid = ?')->execute([$balance, $customer['card_uid']]);
    }
    $pdo->prepare('UPDATE sessions SET slot_minutes = slot_minutes + ?, amount = amount + ? WHERE id = ?')
        ->execute([$minutes, $price, $sessionId]);
    $tableStmt = $pdo->prepare('SELECT id FROM club_tables WHERE name = ? FOR UPDATE');
    $tableStmt->execute([$session['table_name']]);
    $tableId = $tableStmt->fetchColumn();
    if (!$tableId) {
        $pdo->rollBack();
        jsonResponse(['error' => 'The session table no longer exists.'], 409);
    }
    $pdo->prepare('UPDATE club_tables SET slot_minutes = slot_minutes + ?, balance = ? WHERE id = ?')
        ->execute([$minutes, $balance, $tableId]);
    recordWalletTransaction($pdo, $customer['name'], 'slot', 'Wallet', -$price, $balance, 'Extended ' . $session['table_name'] . ' slot');
    recordAudit($pdo, 'Extended table slot', $session['table_name'] . ': +' . $minutes . ' minutes');
    $pdo->commit();
    jsonResponse(['ok' => true, 'balance' => $balance, 'minutes' => $minutes]);
}

$pdo->rollBack();
jsonResponse(['error' => 'Unsupported session action.'], 400);
