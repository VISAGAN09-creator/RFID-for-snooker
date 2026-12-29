<?php
require_once __DIR__ . '/db.php';

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $stmt = $pdo->query(
        'SELECT id, table_name AS `table`, customer, customer_id, time_slot AS `time`,
                starts_at, duration_minutes, status, mode, created_at
         FROM bookings ORDER BY COALESCE(starts_at, created_at) DESC'
    );
    jsonResponse($stmt->fetchAll());
}

requireMethod('POST');
$body = getJsonBody();
if (($body['action'] ?? '') === 'status') {
    $id = trim($body['id'] ?? '');
    $status = strtolower(trim($body['status'] ?? ''));
    if ($id === '' || !in_array($status, ['confirmed', 'seated', 'cancelled', 'no_show'], true)) {
        jsonResponse(['error' => 'A booking and valid status are required.'], 400);
    }
    $stmt = $pdo->prepare('UPDATE bookings SET status = ? WHERE id = ?');
    $stmt->execute([$status, $id]);
    if ($stmt->rowCount() === 0) {
        jsonResponse(['error' => 'Booking not found.'], 404);
    }
    recordAudit($pdo, 'Updated booking status', $id . ' → ' . $status);
    jsonResponse(['ok' => true]);
}

$table = trim($body['table'] ?? '');
$customer = trim($body['customer'] ?? '');
$time = trim($body['time'] ?? '');
$customerId = trim($body['customer_id'] ?? '');
$duration = filter_var($body['duration_minutes'] ?? 60, FILTER_VALIDATE_INT);
$mode = strtolower(trim($body['mode'] ?? 'slot'));
$startsAt = trim($body['starts_at'] ?? '');

if ($table === '' || $customer === '' || $time === '' || $duration === false || $duration < 1 || $duration > 720) {
    jsonResponse(['error' => 'Table, customer, time and a valid duration are required.'], 400);
}
if (!in_array($mode, ['slot', 'losers'], true)) {
    jsonResponse(['error' => 'Booking mode must be slot or losers.'], 400);
}

$startValue = null;
if ($startsAt !== '') {
    $date = DateTime::createFromFormat('Y-m-d H:i:s', $startsAt)
        ?: DateTime::createFromFormat('Y-m-d\TH:i', $startsAt);
    if (!$date) {
        jsonResponse(['error' => 'Booking date and time are invalid.'], 400);
    }
    $startValue = $date->format('Y-m-d H:i:s');
}

$pdo->beginTransaction();
$tableStmt = $pdo->prepare('SELECT name FROM club_tables WHERE name = ? FOR UPDATE');
$tableStmt->execute([$table]);
if (!$tableStmt->fetch()) {
    $pdo->rollBack();
    jsonResponse(['error' => 'The selected table does not exist.'], 404);
}
if ($startValue === null) {
    $pdo->rollBack();
    jsonResponse(['error' => 'A booking date and start time are required.'], 400);
}
if (strtotime($startValue) < time()) {
    $pdo->rollBack();
    jsonResponse(['error' => 'A booking cannot be made in the past.'], 400);
}
$overlap = $pdo->prepare(
    "SELECT id FROM bookings
     WHERE table_name = ? AND status IN ('confirmed', 'seated')
       AND starts_at < DATE_ADD(?, INTERVAL duration_minutes MINUTE)
       AND DATE_ADD(starts_at, INTERVAL duration_minutes MINUTE) > ?
     LIMIT 1 FOR UPDATE"
);
$overlap->execute([$table, $startValue, $startValue]);
if ($overlap->fetch()) {
    $pdo->rollBack();
    jsonResponse(['error' => 'That table is already booked for the selected time.'], 409);
}

$fee = 0.0;
if ($mode === 'slot') {
    if ($customerId === '') {
        $pdo->rollBack();
        jsonResponse(['error' => 'Select a registered customer for a prepaid booking.'], 400);
    }
    $customerStmt = $pdo->prepare('SELECT id, name, balance, card_uid FROM customers WHERE id = ? FOR UPDATE');
    $customerStmt->execute([$customerId]);
    $customerRecord = $customerStmt->fetch();
    if (!$customerRecord) {
        $pdo->rollBack();
        jsonResponse(['error' => 'Customer not found.'], 404);
    }
    $settings = $pdo->query('SELECT slot_minutes, slot_price FROM settings WHERE id = 1')->fetch();
    $fee = round(((float) $settings['slot_price'] / max(1, (int) $settings['slot_minutes'])) * $duration, 2);
    if ((float) $customerRecord['balance'] < $fee) {
        $pdo->rollBack();
        jsonResponse(['error' => 'Insufficient wallet balance for this prepaid booking.'], 409);
    }
    $balance = round((float) $customerRecord['balance'] - $fee, 2);
    $pdo->prepare('UPDATE customers SET balance = ?, total_spent = total_spent + ? WHERE id = ?')
        ->execute([$balance, $fee, $customerId]);
    if ($customerRecord['card_uid']) {
        $pdo->prepare('UPDATE cards SET balance = ? WHERE uid = ?')->execute([$balance, $customerRecord['card_uid']]);
    }
    recordWalletTransaction($pdo, $customerRecord['name'], 'booking', 'Wallet', -$fee, $balance, 'Prepaid booking: ' . $table);
}

$id = makeId('b');
$stmt = $pdo->prepare(
    "INSERT INTO bookings
      (id, table_name, customer, customer_id, time_slot, starts_at, duration_minutes, status, mode)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'confirmed', ?)"
);
$stmt->execute([$id, $table, $customer, $customerId ?: null, $time, $startValue, $duration, $mode]);
recordAudit($pdo, 'Created booking', $table . ': ' . $customer . ' (' . $time . ')');
$pdo->commit();
jsonResponse(['ok' => true, 'id' => $id], 201);
