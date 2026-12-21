<?php
require_once __DIR__ . '/db.php';

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $stmt = $pdo->query(
        "SELECT t.*,
                (SELECT s.id FROM sessions s WHERE s.table_name = t.name AND s.status IN ('active', 'paused')
                 ORDER BY s.started_at DESC LIMIT 1) AS session_id,
                (SELECT s.status FROM sessions s WHERE s.table_name = t.name AND s.status IN ('active', 'paused')
                 ORDER BY s.started_at DESC LIMIT 1) AS session_status,
                (SELECT s.started_at FROM sessions s WHERE s.table_name = t.name AND s.status IN ('active', 'paused')
                 ORDER BY s.started_at DESC LIMIT 1) AS session_started_at,
                (SELECT s.paused_at FROM sessions s WHERE s.table_name = t.name AND s.status IN ('active', 'paused')
                 ORDER BY s.started_at DESC LIMIT 1) AS session_paused_at
         FROM club_tables t ORDER BY t.number ASC"
    );
    $tables = $stmt->fetchAll();
    $frameRate = (float) $pdo->query('SELECT frame_rate FROM settings WHERE id = 1')->fetchColumn();
    foreach ($tables as &$table) {
        if ($table['game_type'] === 'winner_stays') {
            $table['frame_rate'] = $frameRate;
        }
    }
    unset($table);
    jsonResponse($tables);
}

requireMethod('POST');
$body = getJsonBody();
$action = trim($body['action'] ?? '');
$tableId = trim($body['id'] ?? '');
if ($tableId === '') {
    jsonResponse(['error' => 'A table is required.'], 400);
}

if ($action === 'configure') {
    $name = trim($body['name'] ?? '');
    $type = trim($body['type'] ?? '');
    $rate = filter_var($body['rate_per_min'] ?? null, FILTER_VALIDATE_FLOAT);
    $frameRate = filter_var($body['frame_rate'] ?? null, FILTER_VALIDATE_FLOAT);
    if ($name === '' || strlen($name) > 60 || !in_array($type, ['Full Snooker (12ft)', 'Pool / 8-Ball', 'Winner Stays'], true)
        || $rate === false || !is_finite((float) $rate) || $rate < 0 || $rate > 10000
        || ($frameRate !== false && (!is_finite((float) $frameRate) || $frameRate < 0 || $frameRate > 100000))) {
        jsonResponse(['error' => 'Enter a valid table name, type and rate.'], 400);
    }
    $pdo->beginTransaction();
    $tableStmt = $pdo->prepare('SELECT name, type, status FROM club_tables WHERE id = ? FOR UPDATE');
    $tableStmt->execute([$tableId]);
    $existingTable = $tableStmt->fetch();
    if (!$existingTable) {
        $pdo->rollBack();
        jsonResponse(['error' => 'Table not found.'], 404);
    }
    if ($existingTable['status'] === 'playing'
        && ($existingTable['name'] !== $name || $existingTable['type'] !== $type)) {
        $pdo->rollBack();
        jsonResponse(['error' => 'A table name or type cannot change during an active session.'], 409);
    }
    $nameStmt = $pdo->prepare('SELECT id FROM club_tables WHERE name = ? AND id <> ?');
    $nameStmt->execute([$name, $tableId]);
    if ($nameStmt->fetch()) {
        $pdo->rollBack();
        jsonResponse(['error' => 'Table names must be unique.'], 409);
    }
    $stmt = $pdo->prepare(
        'UPDATE club_tables SET name = ?, type = ?, rate_per_min = ?, frame_rate = ?, game_type = ? WHERE id = ?'
    );
    $gameType = $type === 'Winner Stays' ? 'winner_stays' : ($type === 'Pool / 8-Ball' ? 'pool' : 'snooker');
    $stmt->execute([$name, $type, $rate, $frameRate === false ? 60 : $frameRate, $gameType, $tableId]);
    recordAudit($pdo, 'Updated table settings', $name . ': ' . number_format((float) $rate, 2) . ' per minute');
    $pdo->commit();
    jsonResponse(['ok' => true]);
}

if ($action === 'start') {
    $uid = strtoupper(trim($body['card_uid'] ?? ''));
    $requestedSlot = filter_var($body['slot_minutes'] ?? 0, FILTER_VALIDATE_INT);
    if ($uid === '' || $requestedSlot === false || $requestedSlot < 0 || $requestedSlot > 720) {
        jsonResponse(['error' => 'A valid RFID UID and slot duration are required.'], 400);
    }

    $pdo->beginTransaction();
    $tableStmt = $pdo->prepare('SELECT * FROM club_tables WHERE id = ? FOR UPDATE');
    $tableStmt->execute([$tableId]);
    $table = $tableStmt->fetch();
    if (!$table) {
        $pdo->rollBack();
        jsonResponse(['error' => 'Table not found.'], 404);
    }
    if ($table['status'] !== 'free') {
        $pdo->rollBack();
        jsonResponse(['error' => 'This table is not available.'], 409);
    }

    $cardStmt = $pdo->prepare(
        'SELECT c.uid, c.customer, c.status, cu.id AS customer_id, cu.balance
         FROM cards c LEFT JOIN customers cu ON cu.card_uid = c.uid
         WHERE c.uid = ? FOR UPDATE'
    );
    $cardStmt->execute([$uid]);
    $card = $cardStmt->fetch();
    if (!$card || !$card['customer_id']) {
        $pdo->rollBack();
        jsonResponse(['error' => 'RFID card is not linked to a customer.'], 404);
    }
    if ($card['status'] !== 'active') {
        $pdo->rollBack();
        jsonResponse(['error' => 'This RFID card is blocked or inactive.'], 409);
    }

    $busyStmt = $pdo->prepare(
        "SELECT id FROM sessions WHERE card_uid = ? AND status IN ('active','paused') LIMIT 1"
    );
    $busyStmt->execute([$uid]);
    if ($busyStmt->fetch()) {
        $pdo->rollBack();
        jsonResponse(['error' => 'This card already has an active session.'], 409);
    }

    $settings = $pdo->query('SELECT * FROM settings WHERE id = 1')->fetch();
    $slotMinutes = (int) $requestedSlot;
    if ($slotMinutes === 0 && $settings['billing_mode'] === 'FIXED_SLOT') {
        $slotMinutes = (int) $settings['slot_minutes'];
    }
    $rate = (float) ($table['rate_per_min'] ?: $settings['per_minute_rate']);
    $charge = $slotMinutes > 0
        ? round(((float) $settings['slot_price'] / max(1, (int) $settings['slot_minutes'])) * $slotMinutes, 2)
        : 0.0;
    $minimum = round($rate * max(1, (int) $settings['minimum_charge_minutes']), 2);
    $balance = (float) $card['balance'];
    if ($balance < ($charge > 0 ? $charge : $minimum)) {
        $required = $charge > 0 ? $charge : $minimum;
        $pdo->rollBack();
        jsonResponse([
            'error' => 'Insufficient wallet balance. Required: ₹' . number_format($required, 2),
        ], 409);
    }

    if ($charge > 0) {
        $balance = round($balance - $charge, 2);
        $pdo->prepare('UPDATE customers SET balance = ?, total_spent = total_spent + ?, visits = visits + 1, last_visit_at = NOW() WHERE id = ?')
            ->execute([$balance, $charge, $card['customer_id']]);
        $pdo->prepare('UPDATE cards SET balance = ? WHERE uid = ?')->execute([$balance, $uid]);
        recordWalletTransaction($pdo, $card['customer'], 'slot', 'Wallet', -$charge, $balance, $table['name'] . ' (' . $slotMinutes . 'm slot)');
    } else {
        $pdo->prepare('UPDATE customers SET visits = visits + 1, last_visit_at = NOW() WHERE id = ?')
            ->execute([$card['customer_id']]);
    }

    $sessionId = makeId('s');
    $session = $pdo->prepare(
        "INSERT INTO sessions
          (id, table_name, customer_id, customer, card_uid, game_type, duration_min, amount, status, started_at, pricing_rate, slot_minutes)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?, 'active', NOW(), ?, ?)"
    );
    $gameType = $table['game_type'] === 'pool' ? 'Pool' : 'Snooker';
    $session->execute([
        $sessionId,
        $table['name'],
        $card['customer_id'],
        $card['customer'],
        $uid,
        $gameType,
        $charge,
        $rate,
        $slotMinutes,
    ]);
    $pdo->prepare(
        "UPDATE club_tables SET status = 'playing', player = ?, card_uid = ?, started_at = NOW(),
          slot_minutes = ?, balance = ? WHERE id = ?"
    )->execute([$card['customer'], $uid, $slotMinutes, $balance, $tableId]);
    recordAudit($pdo, 'Started table session', $table['name'] . ': ' . $card['customer']);
    $pdo->commit();
    jsonResponse([
        'ok' => true,
        'session_id' => $sessionId,
        'charge' => $charge,
        'balance' => $balance,
        'slot_minutes' => $slotMinutes,
    ], 201);
}

if ($action === 'stop') {
    $pdo->beginTransaction();
    $tableStmt = $pdo->prepare('SELECT * FROM club_tables WHERE id = ? FOR UPDATE');
    $tableStmt->execute([$tableId]);
    $table = $tableStmt->fetch();
    if (!$table) {
        $pdo->rollBack();
        jsonResponse(['error' => 'Table not found.'], 404);
    }

    $sessionStmt = $pdo->prepare(
        "SELECT * FROM sessions WHERE table_name = ? AND status IN ('active','paused')
         ORDER BY started_at DESC LIMIT 1 FOR UPDATE"
    );
    $sessionStmt->execute([$table['name']]);
    $session = $sessionStmt->fetch();
    if (!$session) {
        $pdo->rollBack();
        jsonResponse(['error' => 'There is no active session on this table.'], 409);
    }

    $durationStmt = $pdo->prepare(
        "SELECT GREATEST(0, TIMESTAMPDIFF(MINUTE, started_at,
          CASE WHEN status = 'paused' THEN paused_at ELSE NOW() END)) AS elapsed
         FROM sessions WHERE id = ?"
    );
    $durationStmt->execute([$session['id']]);
    $elapsed = (int) $durationStmt->fetchColumn();
    $duration = max(1, $elapsed);
    $charge = 0.0;
    $balance = 0.0;
    if ((int) $session['slot_minutes'] === 0) {
        $settings = $pdo->query('SELECT * FROM settings WHERE id = 1')->fetch();
        $duration = max($duration, (int) $settings['minimum_charge_minutes']);
        $rounding = max(1, (int) $settings['rounding_minutes']);
        $duration = (int) (ceil($duration / $rounding) * $rounding);
        $charge = round($duration * (float) $session['pricing_rate'], 2);
        $customerStmt = $pdo->prepare('SELECT id, name, balance, card_uid FROM customers WHERE id = ? FOR UPDATE');
        $customerStmt->execute([$session['customer_id']]);
        $customer = $customerStmt->fetch();
        if (!$customer) {
            $pdo->rollBack();
            jsonResponse(['error' => 'The active session customer no longer exists.'], 409);
        }
        $charge = min($charge, (float) $customer['balance']);
        $balance = round((float) $customer['balance'] - $charge, 2);
        $pdo->prepare('UPDATE customers SET balance = ?, total_spent = total_spent + ? WHERE id = ?')
            ->execute([$balance, $charge, $customer['id']]);
        if ($customer['card_uid']) {
            $pdo->prepare('UPDATE cards SET balance = ? WHERE uid = ?')->execute([$balance, $customer['card_uid']]);
        }
        if ($charge > 0) {
            recordWalletTransaction($pdo, $customer['name'], 'session', 'Wallet', -$charge, $balance, $table['name'] . ' session');
        }
    } else {
        $customerStmt = $pdo->prepare('SELECT balance FROM customers WHERE id = ?');
        $customerStmt->execute([$session['customer_id']]);
        $customerBalance = $customerStmt->fetchColumn();
        if ($customerBalance === false) {
            $pdo->rollBack();
            jsonResponse(['error' => 'The active session customer no longer exists.'], 409);
        }
        $balance = (float) $customerBalance;
    }

    $pdo->prepare(
        "UPDATE sessions SET status = 'completed', duration_min = ?, amount = amount + ?, ended_at = NOW() WHERE id = ?"
    )->execute([$duration, $charge, $session['id']]);
    $pdo->prepare(
        "UPDATE club_tables SET status = 'free', player = NULL, card_uid = NULL, started_at = NULL,
          slot_minutes = 0, balance = 0 WHERE id = ?"
    )->execute([$tableId]);
    recordAudit($pdo, 'Stopped table session', $table['name'] . ': ' . $session['customer'] . '; charge ₹' . number_format($charge, 2));
    $pdo->commit();
    jsonResponse(['ok' => true, 'duration_min' => $duration, 'charge' => $charge, 'balance' => $balance]);
}

jsonResponse(['error' => 'Unsupported table action.'], 400);
