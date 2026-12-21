<?php
require_once __DIR__ . '/db.php';

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $stmt = $pdo->query('SELECT * FROM wallet_transactions ORDER BY time DESC LIMIT 500');
    jsonResponse($stmt->fetchAll());
}

requireMethod('POST');
$body = getJsonBody();
$customerId = trim($body['customer_id'] ?? '');
$amount = filter_var($body['amount'] ?? null, FILTER_VALIDATE_FLOAT);
$reason = trim($body['reason'] ?? '');
$actor = trim($body['actor'] ?? 'Owner');
 $type = strtolower(trim($body['type'] ?? 'adjustment'));
if ($customerId === '' || $amount === false || !is_finite((float) $amount) || (float) $amount === 0.0 || $reason === ''
    || !in_array($type, ['refund', 'adjustment'], true) || ($type === 'refund' && (float) $amount < 0)) {
    jsonResponse(['error' => 'Select a customer, enter a non-zero amount and provide a reason.'], 400);
}
if (strlen($reason) > 255) {
    jsonResponse(['error' => 'Reason must be 255 characters or fewer.'], 400);
}

$amount = round((float) $amount, 2);
$pdo->beginTransaction();
$stmt = $pdo->prepare('SELECT id, name, balance, card_uid FROM customers WHERE id = ? FOR UPDATE');
$stmt->execute([$customerId]);
$customer = $stmt->fetch();
if (!$customer) {
    $pdo->rollBack();
    jsonResponse(['error' => 'Customer not found.'], 404);
}
$balance = round((float) $customer['balance'] + $amount, 2);
if ($balance < 0) {
    $pdo->rollBack();
    jsonResponse(['error' => 'Adjustment would make the wallet balance negative.'], 409);
}
$pdo->prepare('UPDATE customers SET balance = ? WHERE id = ?')->execute([$balance, $customerId]);
if ($customer['card_uid']) {
    $pdo->prepare('UPDATE cards SET balance = ? WHERE uid = ?')->execute([$balance, $customer['card_uid']]);
}
$ledgerType = $type === 'refund' ? 'refund' : 'adjustment';
recordWalletTransaction($pdo, $customer['name'], $ledgerType, $type === 'refund' ? 'Cash' : 'System', $amount, $balance, $reason);
recordAudit($pdo, $type === 'refund' ? 'Wallet refund' : 'Wallet adjustment', $customer['name'] . ': ' . number_format($amount, 2) . ' (' . $reason . ')', $actor);
$pdo->commit();
jsonResponse(['ok' => true, 'balance' => $balance]);
