<?php
require_once __DIR__ . '/db.php';

function compactWinnerStaysQueue($pdo, $removedPosition)
{
    $maxPosition = (int) $pdo->query('SELECT COALESCE(MAX(pos), 0) FROM winner_stays_queue')->fetchColumn();
    $offset = $maxPosition + 1;
    if ($offset <= 1) {
        return;
    }
    $shiftUp = $pdo->prepare('UPDATE winner_stays_queue SET pos = pos + ? WHERE pos > ?');
    $shiftUp->execute([$offset, $removedPosition]);
    $shiftDown = $pdo->prepare('UPDATE winner_stays_queue SET pos = pos - ? WHERE pos > ?');
    $shiftDown->execute([$offset + 1, $offset]);
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $table = $pdo->query(
        "SELECT * FROM club_tables WHERE game_type = 'winner_stays' ORDER BY number LIMIT 1"
    )->fetch();
    if ($table) {
        $table['frame_rate'] = (float) $pdo->query('SELECT frame_rate FROM settings WHERE id = 1')->fetchColumn();
    }
    $queue = $pdo->query(
        'SELECT id, pos, name, card_uid FROM winner_stays_queue ORDER BY pos ASC'
    )->fetchAll();
    $history = $pdo->query(
        'SELECT id, champion, challenger, winner, loser, amount, streak, played_at
         FROM frames ORDER BY played_at DESC LIMIT 50'
    )->fetchAll();
    jsonResponse(['table' => $table, 'queue' => $queue, 'history' => $history]);
}

requireMethod('POST');
$body = getJsonBody();
$action = trim($body['action'] ?? '');

if ($action === 'join_queue') {
    $customerId = trim($body['customer_id'] ?? '');
    if ($customerId === '') {
        jsonResponse(['error' => 'Select a customer to add to the queue.'], 400);
    }
    $pdo->beginTransaction();
    $table = $pdo->query(
        "SELECT id, card_uid FROM club_tables WHERE game_type = 'winner_stays' ORDER BY number LIMIT 1 FOR UPDATE"
    )->fetch();
    if (!$table) {
        $pdo->rollBack();
        jsonResponse(['error' => 'No Winner Stays table is configured.'], 409);
    }
    $customerStmt = $pdo->prepare(
        'SELECT c.id, c.name, c.card_uid, ca.status
         FROM customers c LEFT JOIN cards ca ON ca.uid = c.card_uid
         WHERE c.id = ? FOR UPDATE'
    );
    $customerStmt->execute([$customerId]);
    $customer = $customerStmt->fetch();
    if (!$customer || !$customer['card_uid'] || $customer['status'] !== 'active') {
        $pdo->rollBack();
        jsonResponse(['error' => 'Customer needs an active linked RFID card to join the queue.'], 409);
    }
    if ($table['card_uid'] && $table['card_uid'] === $customer['card_uid']) {
        $pdo->rollBack();
        jsonResponse(['error' => 'The current champion cannot join their own challenger queue.'], 409);
    }
    $existing = $pdo->prepare('SELECT id FROM winner_stays_queue WHERE card_uid = ?');
    $existing->execute([$customer['card_uid']]);
    if ($existing->fetch()) {
        $pdo->rollBack();
        jsonResponse(['error' => 'This customer is already in the queue.'], 409);
    }
    $position = (int) $pdo->query('SELECT COALESCE(MAX(pos), 0) + 1 FROM winner_stays_queue')->fetchColumn();
    $pdo->prepare('INSERT INTO winner_stays_queue (pos, name, card_uid) VALUES (?, ?, ?)')
        ->execute([$position, $customer['name'], $customer['card_uid']]);
    recordAudit($pdo, 'Joined Winner Stays queue', $customer['name']);
    $pdo->commit();
    jsonResponse(['ok' => true, 'position' => $position], 201);
}

if ($action === 'leave_queue') {
    $queueId = filter_var($body['id'] ?? null, FILTER_VALIDATE_INT);
    if ($queueId === false || $queueId < 1) {
        jsonResponse(['error' => 'A valid queue entry is required.'], 400);
    }
    $pdo->beginTransaction();
    $table = $pdo->query(
        "SELECT id FROM club_tables WHERE game_type = 'winner_stays' ORDER BY number LIMIT 1 FOR UPDATE"
    )->fetch();
    if (!$table) {
        $pdo->rollBack();
        jsonResponse(['error' => 'No Winner Stays table is configured.'], 409);
    }
    $stmt = $pdo->prepare('SELECT * FROM winner_stays_queue WHERE id = ? FOR UPDATE');
    $stmt->execute([$queueId]);
    $entry = $stmt->fetch();
    if (!$entry) {
        $pdo->rollBack();
        jsonResponse(['error' => 'Queue entry not found.'], 404);
    }
    $pdo->prepare('DELETE FROM winner_stays_queue WHERE id = ?')->execute([$queueId]);
    compactWinnerStaysQueue($pdo, (int) $entry['pos']);
    recordAudit($pdo, 'Left Winner Stays queue', $entry['name']);
    $pdo->commit();
    jsonResponse(['ok' => true]);
}

if ($action === 'record_frame') {
    $pdo->beginTransaction();
    $table = $pdo->query(
        "SELECT * FROM club_tables WHERE game_type = 'winner_stays' ORDER BY number LIMIT 1 FOR UPDATE"
    )->fetch();
    if (!$table || !$table['player']) {
        $pdo->rollBack();
        jsonResponse(['error' => 'There is no active Winner Stays champion.'], 409);
    }

    $queueStmt = $pdo->query('SELECT * FROM winner_stays_queue ORDER BY pos ASC LIMIT 1 FOR UPDATE');
    $challenger = $queueStmt->fetch();
    if (!$challenger) {
        $pdo->rollBack();
        jsonResponse(['error' => 'Add a challenger to the queue before recording a frame.'], 409);
    }
    if ($challenger['card_uid'] === $table['card_uid']) {
        $pdo->rollBack();
        jsonResponse(['error' => 'The active champion cannot be charged as their own challenger.'], 409);
    }
    $settings = $pdo->query('SELECT frame_payer, frame_rate FROM settings WHERE id = 1')->fetch();
    $loserStmt = $pdo->prepare('SELECT id, name, balance, card_uid FROM customers WHERE card_uid = ? FOR UPDATE');
    $loserStmt->execute([$challenger['card_uid']]);
    $loser = $loserStmt->fetch();
    if (!$loser) {
        $pdo->rollBack();
        jsonResponse(['error' => 'The queued challenger is not linked to a customer.'], 409);
    }

    $fee = (float) $settings['frame_rate'];
    if ((float) $loser['balance'] < $fee) {
        $pdo->rollBack();
        jsonResponse(['error' => $loser['name'] . ' does not have enough wallet balance for this frame.'], 409);
    }
    $balance = round((float) $loser['balance'] - $fee, 2);
    $pdo->prepare('UPDATE customers SET balance = ?, total_spent = total_spent + ? WHERE id = ?')
        ->execute([$balance, $fee, $loser['id']]);
    $pdo->prepare('UPDATE cards SET balance = ? WHERE uid = ?')->execute([$balance, $loser['card_uid']]);
    recordWalletTransaction($pdo, $loser['name'], 'frame', 'Wallet', -$fee, $balance, 'Winner Stays frame (' . $table['name'] . ')');

    $totalCharged = $fee;
    if ($settings['frame_payer'] === 'ALL_PLAYERS_PAY') {
        $championStmt = $pdo->prepare('SELECT id, name, balance, card_uid FROM customers WHERE card_uid = ? FOR UPDATE');
        $championStmt->execute([$table['card_uid']]);
        $champion = $championStmt->fetch();
        if (!$champion || (float) $champion['balance'] < $fee) {
            $pdo->rollBack();
            jsonResponse(['error' => 'The champion does not have enough wallet balance for this frame.'], 409);
        }
        $championBalance = round((float) $champion['balance'] - $fee, 2);
        $pdo->prepare('UPDATE customers SET balance = ?, total_spent = total_spent + ? WHERE id = ?')
            ->execute([$championBalance, $fee, $champion['id']]);
        $pdo->prepare('UPDATE cards SET balance = ? WHERE uid = ?')->execute([$championBalance, $champion['card_uid']]);
        recordWalletTransaction($pdo, $champion['name'], 'frame', 'Wallet', -$fee, $championBalance, 'Winner Stays frame (' . $table['name'] . ')');
        $pdo->prepare('UPDATE club_tables SET balance = ? WHERE id = ?')->execute([$championBalance, $table['id']]);
        $totalCharged += $fee;
    }

    $streak = (int) $table['streak'] + 1;
    if ($settings['frame_payer'] !== 'ALL_PLAYERS_PAY') {
        $championBalanceStmt = $pdo->prepare('SELECT balance FROM customers WHERE card_uid = ?');
        $championBalanceStmt->execute([$table['card_uid']]);
        $championBalance = (float) ($championBalanceStmt->fetchColumn() ?: 0);
    }
    $pdo->prepare('UPDATE club_tables SET streak = ?, frame_rate = ?, balance = ? WHERE id = ?')
        ->execute([$streak, $fee, $championBalance, $table['id']]);
    $pdo->prepare(
        'INSERT INTO frames (id, table_id, champion, challenger, winner, loser, amount, streak)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )->execute([
        makeId('f'),
        $table['id'],
        $table['player'],
        $challenger['name'],
        $table['player'],
        $challenger['name'],
        $totalCharged,
        $streak,
    ]);

    $pdo->prepare('DELETE FROM winner_stays_queue WHERE id = ?')->execute([$challenger['id']]);
    compactWinnerStaysQueue($pdo, 1);
    $nextPos = (int) $pdo->query('SELECT COALESCE(MAX(pos), 0) + 1 FROM winner_stays_queue')->fetchColumn();
    $pdo->prepare('INSERT INTO winner_stays_queue (pos, name, card_uid) VALUES (?, ?, ?)')
        ->execute([$nextPos, $challenger['name'], $challenger['card_uid']]);
    recordAudit($pdo, 'Recorded Winner Stays frame', $table['player'] . ' defeated ' . $challenger['name']);
    $pdo->commit();
    jsonResponse(['ok' => true, 'streak' => $streak, 'charged' => $totalCharged, 'balance' => $balance]);
}

if ($action === 'settle') {
    $customerId = trim($body['customer_id'] ?? '');
    $amount = filter_var($body['amount'] ?? null, FILTER_VALIDATE_FLOAT);
    $reason = trim($body['reason'] ?? "Winner Stays settlement");
    if ($customerId === '' || $amount === false || !is_finite((float) $amount) || $amount <= 0) {
        jsonResponse(['error' => 'Choose a customer and enter a valid settlement amount.'], 400);
    }
    $pdo->beginTransaction();
    $stmt = $pdo->prepare('SELECT id, name, balance, card_uid FROM customers WHERE id = ? FOR UPDATE');
    $stmt->execute([$customerId]);
    $customer = $stmt->fetch();
    if (!$customer) {
        $pdo->rollBack();
        jsonResponse(['error' => 'Customer not found.'], 404);
    }
    $amount = round((float) $amount, 2);
    if ((float) $customer['balance'] < $amount) {
        $pdo->rollBack();
        jsonResponse(['error' => 'Insufficient wallet balance.'], 409);
    }
    $balance = round((float) $customer['balance'] - $amount, 2);
    $pdo->prepare('UPDATE customers SET balance = ?, total_spent = total_spent + ? WHERE id = ?')
        ->execute([$balance, $amount, $customerId]);
    if ($customer['card_uid']) {
        $pdo->prepare('UPDATE cards SET balance = ? WHERE uid = ?')->execute([$balance, $customer['card_uid']]);
    }
    recordWalletTransaction($pdo, $customer['name'], 'frame', 'Wallet', -$amount, $balance, $reason);
    recordAudit($pdo, 'Settled Winner Stays game', $customer['name'] . ': ' . number_format($amount, 2));
    $pdo->commit();
    jsonResponse(['ok' => true, 'balance' => $balance]);
}

jsonResponse(['error' => 'Unsupported Winner Stays action.'], 400);
