<?php
require_once __DIR__ . '/db.php';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $body = getJsonBody();
    $customerId = $body['customer_id'] ?? '';
    $amount = floatval($body['amount'] ?? 0);
    $method = $body['method'] ?? 'UPI';

    if (!$customerId || $amount <= 0) {
        http_response_code(400);
        echo json_encode(['error' => 'Invalid customer or amount']);
        exit;
    }

    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare('SELECT * FROM customers WHERE id = ? FOR UPDATE');
        $stmt->execute([$customerId]);
        $cust = $stmt->fetch();
        if (!$cust) {
            throw new Exception('Customer not found');
        }

        $newBal = floatval($cust['balance']) + $amount;
        $pdo->prepare('UPDATE customers SET balance = ? WHERE id = ?')->execute([$newBal, $customerId]);
        $pdo->prepare('UPDATE cards SET balance = ? WHERE uid = ?')->execute([$newBal, $cust['card_uid']]);

        $lid = 'l' . time() . rand(10, 99);
        $pdo->prepare("INSERT INTO wallet_transactions (id, customer, type, method, amount, balance_after, note) VALUES (?, ?, 'topup', ?, ?, ?, 'Counter recharge')")
            ->execute([$lid, $cust['name'], $method, $amount, $newBal]);

        $pdo->commit();
        echo json_encode(['ok' => true, 'balance' => $newBal]);
    } catch (Exception $e) {
        $pdo->rollBack();
        http_response_code(500);
        echo json_encode(['error' => $e->getMessage()]);
    }
    exit;
}
