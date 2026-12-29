<?php
require_once __DIR__ . '/db.php';
requireMethod('POST');

$body = getJsonBody();
$customerId = trim($body['customer_id'] ?? '');
$amount = filter_var($body['amount'] ?? null, FILTER_VALIDATE_FLOAT);
$method = strtoupper(trim($body['method'] ?? 'UPI'));
$key = trim($body['idempotency_key'] ?? '');

if ($customerId === '' || $amount === false || !is_finite((float) $amount) || $amount <= 0) {
    jsonResponse(['error' => 'Enter a valid customer and top-up amount.'], 400);
}
if (!in_array($method, ['UPI', 'CASH'], true)) {
    jsonResponse(['error' => 'Payment method must be Cash or UPI.'], 400);
}
$method = $method === 'CASH' ? 'Cash' : 'UPI';
if ($key !== '') {
    $existing = $pdo->prepare(
        'SELECT balance_after FROM wallet_transactions WHERE idempotency_key = ? LIMIT 1'
    );
    $existing->execute([$key . ':topup']);
    $entry = $existing->fetch();
    if ($entry) {
        jsonResponse(['ok' => true, 'balance' => (float) $entry['balance_after'], 'bonus' => 0, 'duplicate' => true]);
    }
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
$balance = round((float) $customer['balance'] + $amount, 2);
$bonusRule = $pdo->prepare(
    'SELECT bonus_amount FROM bonus_rules
     WHERE active = 1 AND min_recharge <= ?
     ORDER BY min_recharge DESC LIMIT 1'
);
$bonusRule->execute([$amount]);
$bonus = (float) ($bonusRule->fetchColumn() ?: 0);
$newBalance = round($balance + $bonus, 2);

$pdo->prepare('UPDATE customers SET balance = ?, last_visit_at = NOW() WHERE id = ?')
    ->execute([$newBalance, $customerId]);
$pdo->prepare('UPDATE cards SET balance = ? WHERE uid = ?')
    ->execute([$newBalance, $customer['card_uid']]);
recordWalletTransaction($pdo, $customer['name'], 'topup', $method, $amount, $balance, 'Counter recharge', $key ? $key . ':topup' : null);
if ($bonus > 0) {
    recordWalletTransaction($pdo, $customer['name'], 'bonus', 'Bonus', $bonus, $newBalance, 'Recharge bonus', $key ? $key . ':bonus' : null);
}
recordAudit($pdo, 'Wallet recharge', $customer['name'] . ': ' . number_format($amount, 2) . ' (' . $method . ')');
$pdo->commit();

jsonResponse(['ok' => true, 'balance' => $newBalance, 'bonus' => $bonus]);
