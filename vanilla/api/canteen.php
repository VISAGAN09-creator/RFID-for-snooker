<?php
require_once __DIR__ . '/db.php';

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $stmt = $pdo->query('SELECT id, name, category, price, stock, available FROM products ORDER BY category, name');
    jsonResponse($stmt->fetchAll());
}

requireMethod('POST');
$body = getJsonBody();
$productId = trim($body['id'] ?? '');
$quantity = filter_var($body['quantity'] ?? 1, FILTER_VALIDATE_INT);
$method = ucfirst(strtolower(trim($body['method'] ?? 'Cash')));
$customerId = trim($body['customer_id'] ?? '');

if ($productId === '' || $quantity === false || $quantity < 1 || $quantity > 100) {
    jsonResponse(['error' => 'Choose a product and a valid quantity.'], 400);
}
if (!in_array($method, ['Cash', 'Upi', 'Wallet'], true)) {
    jsonResponse(['error' => 'Payment method must be Cash, UPI or Wallet.'], 400);
}
$method = $method === 'Upi' ? 'UPI' : $method;

$pdo->beginTransaction();
$productStmt = $pdo->prepare('SELECT * FROM products WHERE id = ? AND available = 1 FOR UPDATE');
$productStmt->execute([$productId]);
$product = $productStmt->fetch();
if (!$product) {
    $pdo->rollBack();
    jsonResponse(['error' => 'Product is unavailable.'], 404);
}
if ((int) $product['stock'] < $quantity) {
    $pdo->rollBack();
    jsonResponse(['error' => 'There is not enough stock for this order.'], 409);
}

$total = round((float) $product['price'] * $quantity, 2);
$customerName = null;
$sessionId = null;
$customer = null;
if ($customerId !== '') {
    $customerStmt = $pdo->prepare('SELECT id, name, balance, card_uid FROM customers WHERE id = ? FOR UPDATE');
    $customerStmt->execute([$customerId]);
    $customer = $customerStmt->fetch();
    if (!$customer) {
        $pdo->rollBack();
        jsonResponse(['error' => 'Customer not found.'], 404);
    }
    $customerName = $customer['name'];
    $sessionStmt = $pdo->prepare(
        "SELECT id FROM sessions WHERE customer_id = ? AND status IN ('active', 'paused') ORDER BY started_at DESC LIMIT 1"
    );
    $sessionStmt->execute([$customerId]);
    $sessionId = $sessionStmt->fetchColumn() ?: null;
}

if ($method === 'Wallet') {
    if (!$customer) {
        $pdo->rollBack();
        jsonResponse(['error' => 'Select a customer to charge their wallet.'], 400);
    }
    if ((float) $customer['balance'] < $total) {
        $pdo->rollBack();
        jsonResponse(['error' => 'Insufficient wallet balance for this purchase.'], 409);
    }
    $balance = round((float) $customer['balance'] - $total, 2);
    $pdo->prepare('UPDATE customers SET balance = ?, total_spent = total_spent + ? WHERE id = ?')
        ->execute([$balance, $total, $customerId]);
    if ($customer['card_uid']) {
        $pdo->prepare('UPDATE cards SET balance = ? WHERE uid = ?')->execute([$balance, $customer['card_uid']]);
    }
    recordWalletTransaction($pdo, $customerName, 'canteen', 'Wallet', -$total, $balance, $product['name'] . ' × ' . $quantity);
}

$pdo->prepare('UPDATE products SET stock = stock - ? WHERE id = ?')->execute([$quantity, $productId]);
$sale = $pdo->prepare(
    'INSERT INTO product_sales (id, product_id, product_name, session_id, customer, quantity, unit_price, total, method)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
);
$sale->execute([
    makeId('sale'),
    $productId,
    $product['name'],
    $sessionId,
    $customerName,
    $quantity,
    $product['price'],
    $total,
    $method,
]);
recordAudit($pdo, 'Canteen sale', $product['name'] . ' × ' . $quantity . ' (' . $method . ')');
$pdo->commit();

jsonResponse(['ok' => true, 'total' => $total, 'method' => $method]);
