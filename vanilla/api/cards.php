<?php
require_once __DIR__ . '/db.php';

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $stmt = $pdo->query('SELECT uid, customer, status, balance, issued_at, replaced_by FROM cards ORDER BY issued_at DESC, uid ASC');
    jsonResponse($stmt->fetchAll());
}

requireMethod('POST');
$body = getJsonBody();
$action = trim($body['action'] ?? 'status');

if ($action === 'replace') {
    $oldUid = strtoupper(trim($body['old_uid'] ?? ''));
    $newUid = strtoupper(trim($body['new_uid'] ?? ''));
    if ($oldUid === '' || $newUid === '' || $oldUid === $newUid || strlen($newUid) > 40) {
        jsonResponse(['error' => 'Enter different, valid old and new card UIDs.'], 400);
    }

    $pdo->beginTransaction();
    $oldStmt = $pdo->prepare('SELECT * FROM cards WHERE uid = ? FOR UPDATE');
    $oldStmt->execute([$oldUid]);
    $oldCard = $oldStmt->fetch();
    if (!$oldCard || $oldCard['status'] !== 'active') {
        $pdo->rollBack();
        jsonResponse(['error' => 'Only an active card can be replaced.'], 409);
    }
    $exists = $pdo->prepare('SELECT uid FROM cards WHERE uid = ?');
    $exists->execute([$newUid]);
    if ($exists->fetch()) {
        $pdo->rollBack();
        jsonResponse(['error' => 'The new card UID is already in use.'], 409);
    }

    $customer = $pdo->prepare('SELECT id FROM customers WHERE card_uid = ? FOR UPDATE');
    $customer->execute([$oldUid]);
    $customerId = $customer->fetchColumn();
    if (!$customerId) {
        $pdo->rollBack();
        jsonResponse(['error' => 'The card is not linked to a customer.'], 409);
    }
    $pdo->prepare("UPDATE cards SET status = 'replaced', replaced_by = ? WHERE uid = ?")
        ->execute([$newUid, $oldUid]);
    $pdo->prepare(
        "INSERT INTO cards (uid, customer, status, balance, issued_at) VALUES (?, ?, 'active', ?, CURDATE())"
    )->execute([$newUid, $oldCard['customer'], $oldCard['balance']]);
    $pdo->prepare('UPDATE customers SET card_uid = ? WHERE id = ?')->execute([$newUid, $customerId]);
    $pdo->prepare('UPDATE club_tables SET card_uid = ? WHERE card_uid = ?')->execute([$newUid, $oldUid]);
    recordAudit($pdo, 'Replaced RFID card', $oldUid . ' → ' . $newUid . ' (' . $oldCard['customer'] . ')');
    $pdo->commit();
    jsonResponse(['ok' => true, 'uid' => $newUid]);
}

if ($action === 'issue') {
    $uid = strtoupper(trim($body['uid'] ?? ''));
    $customerId = trim($body['customer_id'] ?? '');
    if ($uid === '' || strlen($uid) > 40) {
        jsonResponse(['error' => 'A valid card UID is required.'], 400);
    }
    $pdo->beginTransaction();
    $exists = $pdo->prepare('SELECT uid FROM cards WHERE uid = ? FOR UPDATE');
    $exists->execute([$uid]);
    if ($exists->fetch()) {
        $pdo->rollBack();
        jsonResponse(['error' => 'That card UID is already in use.'], 409);
    }
    $customerName = 'Unassigned';
    $balance = 0.0;
    if ($customerId !== '') {
        $customerStmt = $pdo->prepare('SELECT name, balance, card_uid FROM customers WHERE id = ? FOR UPDATE');
        $customerStmt->execute([$customerId]);
        $customer = $customerStmt->fetch();
        if (!$customer) {
            $pdo->rollBack();
            jsonResponse(['error' => 'Customer not found.'], 404);
        }
        if ($customer['card_uid']) {
            $pdo->rollBack();
            jsonResponse(['error' => 'This customer already has a card. Use Replace Card instead.'], 409);
        }
        $customerName = $customer['name'];
        $balance = (float) $customer['balance'];
        $pdo->prepare('UPDATE customers SET card_uid = ? WHERE id = ?')->execute([$uid, $customerId]);
    }
    $stmt = $pdo->prepare("INSERT INTO cards (uid, customer, status, balance, issued_at) VALUES (?, ?, 'active', ?, CURDATE())");
    $stmt->execute([$uid, $customerName, $balance]);
    recordAudit($pdo, 'Issued RFID card', $uid . ' to ' . $customerName);
    $pdo->commit();
    jsonResponse(['ok' => true, 'uid' => $uid], 201);
}

if ($action === 'delete') {
    $uid = strtoupper(trim($body['uid'] ?? ''));
    if ($uid === '') {
        jsonResponse(['error' => 'A valid card UID is required.'], 400);
    }

    $pdo->beginTransaction();
    $cardStmt = $pdo->prepare('SELECT * FROM cards WHERE uid = ? FOR UPDATE');
    $cardStmt->execute([$uid]);
    $card = $cardStmt->fetch();
    if (!$card) {
        $pdo->rollBack();
        jsonResponse(['error' => 'Card not found.'], 404);
    }

    $activeSession = $pdo->prepare("SELECT id FROM sessions WHERE card_uid = ? AND status IN ('active', 'paused') LIMIT 1 FOR UPDATE");
    $activeSession->execute([$uid]);
    if ($activeSession->fetch()) {
        $pdo->rollBack();
        jsonResponse(['error' => 'Cannot delete a card with an active or paused session.'], 409);
    }

    $activeTable = $pdo->prepare("SELECT id FROM club_tables WHERE card_uid = ? AND status IN ('playing', 'winner_stays') LIMIT 1 FOR UPDATE");
    $activeTable->execute([$uid]);
    if ($activeTable->fetch()) {
        $pdo->rollBack();
        jsonResponse(['error' => 'Cannot delete a card currently in use on a table.'], 409);
    }

    $inQueue = $pdo->prepare('SELECT id FROM winner_stays_queue WHERE card_uid = ? LIMIT 1 FOR UPDATE');
    $inQueue->execute([$uid]);
    if ($inQueue->fetch()) {
        $pdo->rollBack();
        jsonResponse(['error' => 'Remove this player from the Winner Stays queue before deleting the card.'], 409);
    }

    $pdo->prepare('UPDATE customers SET card_uid = NULL WHERE card_uid = ?')->execute([$uid]);
    $pdo->prepare("UPDATE club_tables SET card_uid = NULL WHERE card_uid = ? AND status NOT IN ('playing', 'winner_stays')")->execute([$uid]);
    $pdo->prepare('DELETE FROM cards WHERE uid = ?')->execute([$uid]);
    recordAudit($pdo, 'Deleted card', $uid . ' (' . $card['customer'] . ')');
    $pdo->commit();
    jsonResponse(['ok' => true, 'uid' => $uid]);
}

$uid = strtoupper(trim($body['uid'] ?? ''));
$status = strtolower(trim($body['status'] ?? ''));
if ($uid === '' || !in_array($status, ['active', 'blocked', 'lost'], true)) {
    jsonResponse(['error' => 'A valid card UID and status are required.'], 400);
}
$stmt = $pdo->prepare('UPDATE cards SET status = ? WHERE uid = ?');
$stmt->execute([$status, $uid]);
if ($stmt->rowCount() === 0) {
    $exists = $pdo->prepare('SELECT uid FROM cards WHERE uid = ?');
    $exists->execute([$uid]);
    if (!$exists->fetch()) {
        jsonResponse(['error' => 'Card not found.'], 404);
    }
}
recordAudit($pdo, 'Updated RFID card status', $uid . ' → ' . $status);
jsonResponse(['ok' => true]);
