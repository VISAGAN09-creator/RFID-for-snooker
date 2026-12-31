<?php
require_once __DIR__ . '/db.php';

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $customerId = trim($_GET['id'] ?? '');
    if ($customerId !== '') {
        $customerStmt = $pdo->prepare(
            "SELECT id, name, phone, birthday, notes,
                    COALESCE((SELECT t.name FROM loyalty_tiers t WHERE t.min_lifetime_spend <= customers.total_spent
                              ORDER BY t.min_lifetime_spend DESC LIMIT 1), tier) AS tier,
                    CASE WHEN visits <= 1 THEN 'New'
                         WHEN balance < 200 THEN 'Low balance'
                         WHEN last_visit_at < DATE_SUB(NOW(), INTERVAL 30 DAY) THEN 'Dormant'
                         WHEN COALESCE((SELECT t.name FROM loyalty_tiers t WHERE t.min_lifetime_spend <= customers.total_spent
                                        ORDER BY t.min_lifetime_spend DESC LIMIT 1), tier) = 'VIP' THEN 'VIP'
                         ELSE 'Regular' END AS segment,
                    balance, card_uid,
                    total_spent, visits, joined_at AS created_at, last_visit_at
             FROM customers WHERE id = ?"
        );
        $customerStmt->execute([$customerId]);
        $customer = $customerStmt->fetch();
        if (!$customer) {
            jsonResponse(['error' => 'Customer not found.'], 404);
        }
        $ledger = $pdo->prepare('SELECT * FROM wallet_transactions WHERE customer = ? ORDER BY time DESC LIMIT 100');
        $ledger->execute([$customer['name']]);
        $sessions = $pdo->prepare(
            'SELECT id, table_name AS `table`, game_type, duration_min, amount, status, started_at, ended_at
             FROM sessions WHERE customer = ? ORDER BY started_at DESC LIMIT 100'
        );
        $sessions->execute([$customer['name']]);
        $bookings = $pdo->prepare(
            'SELECT id, table_name AS `table`, time_slot AS `time`, starts_at, duration_minutes, status, created_at
             FROM bookings WHERE customer = ? ORDER BY COALESCE(starts_at, created_at) DESC LIMIT 50'
        );
        $bookings->execute([$customer['name']]);
        $sales = $pdo->prepare(
            'SELECT product_name, quantity, total, method, sold_at FROM product_sales
             WHERE customer = ? ORDER BY sold_at DESC LIMIT 50'
        );
        $sales->execute([$customer['name']]);
        $packages = $pdo->prepare(
            'SELECT cp.id, p.name, cp.hours_remaining, cp.purchased_at, cp.status
             FROM customer_packages cp JOIN packages p ON p.id = cp.package_id
             WHERE cp.customer = ? ORDER BY cp.purchased_at DESC'
        );
        $packages->execute([$customer['name']]);
        jsonResponse([
            'customer' => $customer,
            'ledger' => $ledger->fetchAll(),
            'sessions' => $sessions->fetchAll(),
            'bookings' => $bookings->fetchAll(),
            'sales' => $sales->fetchAll(),
            'packages' => $packages->fetchAll(),
        ]);
    }

    $stmt = $pdo->query(
        "SELECT id, name, phone, birthday, notes,
                COALESCE((SELECT t.name FROM loyalty_tiers t WHERE t.min_lifetime_spend <= customers.total_spent
                          ORDER BY t.min_lifetime_spend DESC LIMIT 1), tier) AS tier,
                CASE WHEN visits <= 1 THEN 'New'
                     WHEN balance < 200 THEN 'Low balance'
                     WHEN last_visit_at < DATE_SUB(NOW(), INTERVAL 30 DAY) THEN 'Dormant'
                     WHEN COALESCE((SELECT t.name FROM loyalty_tiers t WHERE t.min_lifetime_spend <= customers.total_spent
                                    ORDER BY t.min_lifetime_spend DESC LIMIT 1), tier) = 'VIP' THEN 'VIP'
                     ELSE 'Regular' END AS segment,
                balance, card_uid,
                total_spent, visits, joined_at AS created_at, last_visit_at
         FROM customers ORDER BY name ASC"
    );
    jsonResponse($stmt->fetchAll());
}

requireMethod('POST');
$body = getJsonBody();
$name = trim($body['name'] ?? '');
$phone = trim($body['phone'] ?? '');
$uid = strtoupper(trim($body['card_uid'] ?? ''));
$balance = filter_var($body['balance'] ?? 300, FILTER_VALIDATE_FLOAT);

if ($name === '' || $phone === '' || $uid === '') {
    jsonResponse(['error' => 'Name, phone number, and Card UID are required.'], 400);
}
if (preg_match('/^[A-Za-z]+(?:\s+[A-Za-z]+)*$/', $name) !== 1) {
    jsonResponse(['error' => 'Customer name must contain only letters and spaces.'], 400);
}
if (preg_match('/^\d{1,10}$/', $phone) !== 1) {
    jsonResponse(['error' => 'Phone number must contain only digits (up to 10 digits).'], 400);
}
if ($balance === false || !is_finite((float) $balance) || $balance < 0) {
    jsonResponse(['error' => 'Initial balance must be zero or greater.'], 400);
}
if (strlen($name) > 100 || strlen($uid) > 40) {
    jsonResponse(['error' => 'Customer details exceed the allowed length.'], 400);
}

$pdo->beginTransaction();
$stmt = $pdo->prepare('SELECT uid FROM cards WHERE uid = ? FOR UPDATE');
$stmt->execute([$uid]);
if ($stmt->fetch()) {
    $pdo->rollBack();
    jsonResponse(['error' => 'That card UID is already registered.'], 409);
}

$id = makeId('c');
$customer = $pdo->prepare(
    "INSERT INTO customers (id, name, phone, tier, segment, balance, card_uid, total_spent, visits, notes)
     VALUES (?, ?, ?, 'New', 'New', ?, ?, 0, 1, '')"
);
$customer->execute([$id, $name, $phone, $balance, $uid]);

$card = $pdo->prepare(
    "INSERT INTO cards (uid, customer, status, balance, issued_at) VALUES (?, ?, 'active', ?, CURDATE())"
);
$card->execute([$uid, $name, $balance]);

if ($balance > 0) {
    recordWalletTransaction($pdo, $name, 'topup', 'Cash', $balance, $balance, 'Initial wallet balance');
}
recordAudit($pdo, 'Issued RFID card', 'Customer: ' . $name . '; Card: ' . $uid);
$pdo->commit();

jsonResponse(['ok' => true, 'id' => $id], 201);
