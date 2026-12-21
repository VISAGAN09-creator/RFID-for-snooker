<?php
require_once __DIR__ . '/db.php';

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $stmt = $pdo->query('SELECT id, name, hours, price, active FROM packages WHERE active = 1 ORDER BY price');
    jsonResponse($stmt->fetchAll());
}

requireMethod('POST');
$body = getJsonBody();
$customerId = trim($body['customer_id'] ?? '');
$packageId = filter_var($body['package_id'] ?? null, FILTER_VALIDATE_INT);
if ($customerId === '' || $packageId === false || $packageId < 1) {
    jsonResponse(['error' => 'Select a customer and valid package.'], 400);
}

$pdo->beginTransaction();
$customerStmt = $pdo->prepare('SELECT id, name, balance, card_uid FROM customers WHERE id = ? FOR UPDATE');
$customerStmt->execute([$customerId]);
$customer = $customerStmt->fetch();
$packageStmt = $pdo->prepare('SELECT * FROM packages WHERE id = ? AND active = 1 FOR UPDATE');
$packageStmt->execute([$packageId]);
$package = $packageStmt->fetch();
if (!$customer || !$package) {
    $pdo->rollBack();
    jsonResponse(['error' => 'Customer or package was not found.'], 404);
}
$price = (float) $package['price'];
if ((float) $customer['balance'] < $price) {
    $pdo->rollBack();
    jsonResponse(['error' => 'Insufficient wallet balance for this package.'], 409);
}
$balance = round((float) $customer['balance'] - $price, 2);
$pdo->prepare('UPDATE customers SET balance = ?, total_spent = total_spent + ? WHERE id = ?')
    ->execute([$balance, $price, $customerId]);
if ($customer['card_uid']) {
    $pdo->prepare('UPDATE cards SET balance = ? WHERE uid = ?')->execute([$balance, $customer['card_uid']]);
}
$purchaseId = makeId('cp');
$pdo->prepare(
    "INSERT INTO customer_packages (id, package_id, customer, hours_remaining, status)
     VALUES (?, ?, ?, ?, 'active')"
)->execute([$purchaseId, $packageId, $customer['name'], $package['hours']]);
recordWalletTransaction($pdo, $customer['name'], 'package', 'Wallet', -$price, $balance, 'Package purchase: ' . $package['name']);
recordAudit($pdo, 'Sold customer package', $package['name'] . ' to ' . $customer['name']);
$pdo->commit();
jsonResponse(['ok' => true, 'balance' => $balance, 'package_id' => $purchaseId], 201);
