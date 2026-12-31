<?php
require_once __DIR__ . '/db.php';

$type = $_GET['type'] ?? 'staff';
if ($type === 'health') {
    try {
        $pdo->query('SELECT 1');
        jsonResponse(['api' => 'running', 'database' => 'connected']);
    } catch (Throwable $e) {
        error_log('Snooker health check failed: ' . $e->getMessage());
        jsonResponse(['error' => 'Database connection failed.'], 500);
    }
}

if ($type === 'analytics') {
    requireMethod('GET');
    $days = filter_var($_GET['days'] ?? 7, FILTER_VALIDATE_INT);
    if ($days === false || !in_array($days, [7, 30, 60], true)) {
        jsonResponse(['error' => 'Analytics range must be 7, 30 or 60 days.'], 400);
    }
    $daily = $pdo->query(
        'SELECT DATE(`time`) AS day,
                SUM(CASE WHEN amount < 0 THEN -amount ELSE amount END) AS revenue
         FROM wallet_transactions
         WHERE `time` >= DATE_SUB(CURDATE(), INTERVAL ' . (int) $days . ' DAY)
         GROUP BY DATE(`time`) ORDER BY day ASC'
    );
    $payments = $pdo->query(
        "SELECT
           COALESCE(SUM(CASE WHEN method = 'UPI' AND type = 'topup' THEN amount ELSE 0 END), 0) AS upi,
           COALESCE(SUM(CASE WHEN method = 'Cash' AND type = 'topup' THEN amount ELSE 0 END), 0) AS cash
         FROM wallet_transactions WHERE DATE(`time`) = CURDATE()"
    )->fetch();
    $revenueByDay = $pdo->query(
        'SELECT session_day AS day, COALESCE(SUM(amount), 0) AS revenue
         FROM (
           SELECT DATE(started_at) AS session_day, amount
           FROM sessions
           WHERE status = \'completed\' AND started_at >= DATE_SUB(NOW(), INTERVAL ' . (int) $days . ' DAY)
         ) AS completed_sessions
         GROUP BY session_day ORDER BY session_day ASC'
    )->fetchAll();
    $peakHours = $pdo->query(
        'SELECT day_of_week, session_hour AS hour, COALESCE(SUM(amount), 0) AS revenue
         FROM (
           SELECT DAYOFWEEK(started_at) - 1 AS day_of_week, HOUR(started_at) AS session_hour, amount
           FROM sessions
           WHERE status = \'completed\' AND started_at >= DATE_SUB(NOW(), INTERVAL ' . (int) $days . ' DAY)
         ) AS sessions_by_start
         GROUP BY day_of_week, session_hour'
    )->fetchAll();
    $walletSummary = $pdo->query(
        "SELECT COALESCE(SUM(CASE WHEN type = 'topup' THEN amount ELSE 0 END), 0) AS topups,
                COALESCE(SUM(CASE WHEN amount < 0 THEN -amount ELSE 0 END), 0) AS `usage`
         FROM wallet_transactions
         WHERE `time` >= DATE_SUB(NOW(), INTERVAL " . (int) $days . ' DAY)'
    )->fetch();
    $sessionSummary = $pdo->query(
        "SELECT COUNT(*) AS completed_sessions, COALESCE(AVG(duration_min), 0) AS average_minutes,
                COALESCE(SUM(amount), 0) AS revenue
         FROM sessions
         WHERE status = 'completed' AND started_at >= DATE_SUB(NOW(), INTERVAL " . (int) $days . ' DAY)'
    )->fetch();
    $newCustomers = (int) $pdo->query(
        'SELECT COUNT(*) FROM customers WHERE joined_at >= DATE_SUB(NOW(), INTERVAL ' . (int) $days . ' DAY)'
    )->fetchColumn();
    $totalCustomers = (int) $pdo->query('SELECT COUNT(*) FROM customers')->fetchColumn();
    $dailyClose = $pdo->query(
        "SELECT
           COALESCE(SUM(CASE WHEN method = 'Cash' AND type = 'topup' THEN amount
                             WHEN method = 'Cash' AND type = 'refund' THEN -amount ELSE 0 END), 0) AS cash,
           COALESCE(SUM(CASE WHEN method = 'UPI' AND type = 'topup' THEN amount
                             WHEN method = 'UPI' AND type = 'refund' THEN -amount ELSE 0 END), 0) AS upi,
           COALESCE(SUM(CASE WHEN amount < 0 THEN -amount ELSE 0 END), 0) AS `usage`,
           COALESCE(SUM(CASE WHEN type = 'bonus' THEN amount ELSE 0 END), 0) AS bonus
         FROM wallet_transactions WHERE DATE(`time`) = CURDATE()"
    )->fetch();
    $salesClose = $pdo->query(
        "SELECT COALESCE(SUM(CASE WHEN method = 'Cash' THEN total ELSE 0 END), 0) AS cash,
                COALESCE(SUM(CASE WHEN method = 'UPI' THEN total ELSE 0 END), 0) AS upi
         FROM product_sales WHERE DATE(sold_at) = CURDATE()"
    )->fetch();
    $dailyClose['cash'] = (float) $dailyClose['cash'] + (float) $salesClose['cash'];
    $dailyClose['upi'] = (float) $dailyClose['upi'] + (float) $salesClose['upi'];
    $liability = (float) $pdo->query('SELECT COALESCE(SUM(balance), 0) FROM customers')->fetchColumn();
    $tableCount = max(1, (int) $pdo->query('SELECT COUNT(*) FROM club_tables')->fetchColumn());
    $usage = $pdo->query(
        "SELECT COALESCE(SUM(CASE
           WHEN status = 'active' THEN TIMESTAMPDIFF(MINUTE, started_at, NOW())
           WHEN status = 'paused' THEN TIMESTAMPDIFF(MINUTE, started_at, paused_at)
           ELSE duration_min END), 0)
         FROM sessions WHERE started_at >= DATE_SUB(NOW(), INTERVAL " . (int) $days . ' DAY)'
    );
    $utilization = min(100, round(((float) $usage->fetchColumn() / ($tableCount * $days * 14 * 60)) * 100, 1));
    jsonResponse([
        'days' => $days,
        'daily' => $daily->fetchAll(),
        'revenue_by_day' => $revenueByDay,
        'peak_hours' => $peakHours,
        'payments' => $payments,
        'wallet_summary' => $walletSummary,
        'session_summary' => $sessionSummary,
        'new_customers' => $newCustomers,
        'returning_customers' => max(0, $totalCustomers - $newCustomers),
        'daily_close' => $dailyClose,
        'wallet_liability' => $liability,
        'table_utilization' => $utilization,
    ]);
}

if ($type === 'tiers') {
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $stmt = $pdo->query('SELECT id, name, min_lifetime_spend, perks, sort_order FROM loyalty_tiers ORDER BY sort_order');
        jsonResponse($stmt->fetchAll());
    }
    requireMethod('POST');
    $body = getJsonBody();
    $rows = $body['tiers'] ?? null;
    if (!is_array($rows) || !$rows) {
        jsonResponse(['error' => 'At least one loyalty tier is required.'], 400);
    }
    $pdo->beginTransaction();
    $stmt = $pdo->prepare('UPDATE loyalty_tiers SET min_lifetime_spend = ?, perks = ? WHERE id = ?');
    foreach ($rows as $tier) {
        if (!is_array($tier)) {
            $pdo->rollBack();
            jsonResponse(['error' => 'A loyalty tier is invalid.'], 400);
        }
        $id = trim($tier['id'] ?? '');
        $threshold = $tier['min_lifetime_spend'] ?? null;
        $perks = trim($tier['perks'] ?? '');
        if ($id === '' || !is_numeric($threshold) || (float) $threshold < 0 || (float) $threshold > 100000000
            || strlen($perks) > 1000) {
            $pdo->rollBack();
            jsonResponse(['error' => 'A loyalty tier threshold or perks value is invalid.'], 400);
        }
        $stmt->execute([(float) $threshold, $perks, $id]);
        if ($stmt->rowCount() === 0) {
            $check = $pdo->prepare('SELECT id FROM loyalty_tiers WHERE id = ?');
            $check->execute([$id]);
            if (!$check->fetch()) {
                $pdo->rollBack();
                jsonResponse(['error' => 'A loyalty tier no longer exists. Reload the page.'], 409);
            }
        }
    }
    recordAudit($pdo, 'Updated loyalty tier thresholds', 'Updated ' . count($rows) . ' tiers');
    $pdo->commit();
    jsonResponse(['ok' => true]);
}

if ($type === 'bonuses') {
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $stmt = $pdo->query('SELECT id, min_recharge, bonus_amount, active, label FROM bonus_rules ORDER BY min_recharge DESC, id DESC');
        jsonResponse($stmt->fetchAll());
    }
    requireMethod('POST');
    $body = getJsonBody();
    $action = trim($body['action'] ?? 'add');

    if ($action === 'add') {
        $minRecharge = filter_var($body['min_recharge'] ?? null, FILTER_VALIDATE_FLOAT);
        $bonusAmount = filter_var($body['bonus_amount'] ?? null, FILTER_VALIDATE_FLOAT);
        $label = trim($body['label'] ?? '');
        if ($minRecharge === false || !is_finite((float) $minRecharge) || $minRecharge <= 0 || $minRecharge > 10000000) {
            jsonResponse(['error' => 'Enter a valid recharge amount greater than zero.'], 400);
        }
        if ($bonusAmount === false || !is_finite((float) $bonusAmount) || $bonusAmount <= 0 || $bonusAmount > 10000000) {
            jsonResponse(['error' => 'Enter a valid bonus amount greater than zero.'], 400);
        }
        $minRecharge = round((float) $minRecharge, 2);
        $bonusAmount = round((float) $bonusAmount, 2);
        if ($label === '') {
            $minDisplay = fmod($minRecharge, 1.0) === 0.0 ? number_format($minRecharge, 0) : number_format($minRecharge, 2);
            $bonusDisplay = fmod($bonusAmount, 1.0) === 0.0 ? number_format($bonusAmount, 0) : number_format($bonusAmount, 2);
            $label = 'Recharge ₹' . $minDisplay . ', get ₹' . $bonusDisplay . ' bonus';
        }
        if (strlen($label) > 100) {
            jsonResponse(['error' => 'Bonus rule label must be 100 characters or less.'], 400);
        }
        $stmt = $pdo->prepare('INSERT INTO bonus_rules (min_recharge, bonus_amount, active, label) VALUES (?, ?, 1, ?)');
        $stmt->execute([$minRecharge, $bonusAmount, $label]);
        $newId = (int) $pdo->lastInsertId();
        recordAudit($pdo, 'Added recharge bonus rule', $label);
        jsonResponse(['ok' => true, 'id' => $newId], 201);
    }

    if ($action === 'toggle') {
        $id = filter_var($body['id'] ?? null, FILTER_VALIDATE_INT);
        if ($id === false || $id < 1) {
            jsonResponse(['error' => 'A valid bonus rule ID is required.'], 400);
        }
        $stmt = $pdo->prepare('UPDATE bonus_rules SET active = IF(active = 1, 0, 1) WHERE id = ?');
        $stmt->execute([$id]);
        if ($stmt->rowCount() === 0) {
            jsonResponse(['error' => 'Bonus rule not found.'], 404);
        }
        recordAudit($pdo, 'Toggled recharge bonus rule', 'Rule #' . $id);
        jsonResponse(['ok' => true]);
    }

    if ($action === 'delete') {
        $id = filter_var($body['id'] ?? null, FILTER_VALIDATE_INT);
        if ($id === false || $id < 1) {
            jsonResponse(['error' => 'A valid bonus rule ID is required.'], 400);
        }
        $stmt = $pdo->prepare('DELETE FROM bonus_rules WHERE id = ?');
        $stmt->execute([$id]);
        if ($stmt->rowCount() === 0) {
            jsonResponse(['error' => 'Bonus rule not found.'], 404);
        }
        recordAudit($pdo, 'Deleted recharge bonus rule', 'Rule #' . $id);
        jsonResponse(['ok' => true]);
    }

    jsonResponse(['error' => 'Unsupported bonus rule action.'], 400);
}

if ($type === 'audit') {
    requireMethod('GET');
    $stmt = $pdo->query('SELECT * FROM audit_logs ORDER BY time DESC LIMIT 200');
    jsonResponse($stmt->fetchAll());
}

if ($type === 'settings') {
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $stmt = $pdo->query('SELECT * FROM settings WHERE id = 1');
        jsonResponse($stmt->fetch() ?: []);
    }
    requireMethod('POST');
    $body = getJsonBody();
    $fields = [
        'billing_mode' => ['column' => 'billing_mode', 'type' => 'enum', 'values' => ['PER_MINUTE', 'FIXED_SLOT']],
        'per_minute_rate' => ['column' => 'per_minute_rate', 'min' => 0.01, 'max' => 10000],
        'slot_minutes' => ['column' => 'slot_minutes', 'min' => 1, 'max' => 720, 'integer' => true],
        'slot_price' => ['column' => 'slot_price', 'min' => 0.01, 'max' => 1000000],
        'minimum_charge_minutes' => ['column' => 'minimum_charge_minutes', 'min' => 1, 'max' => 720, 'integer' => true],
        'rounding_minutes' => ['column' => 'rounding_minutes', 'min' => 1, 'max' => 60, 'integer' => true],
        'frame_rate' => ['column' => 'frame_rate', 'min' => 0, 'max' => 100000],
        'frame_payer' => ['column' => 'frame_payer', 'type' => 'enum', 'values' => ['LOSER_PAYS', 'ALL_PLAYERS_PAY']],
        'low_balance_alert_minutes' => ['column' => 'low_balance_alert_minutes', 'min' => 1, 'max' => 720, 'integer' => true],
        'receipt_footer' => ['column' => 'receipt_footer', 'type' => 'string', 'max_length' => 255],
        'theme' => ['column' => 'theme', 'type' => 'enum', 'values' => ['dark', 'light']],
    ];
    $updates = [];
    $values = [];
    foreach ($fields as $key => $rule) {
        if (array_key_exists($key, $body)) {
            $value = $body[$key];
            if (($rule['type'] ?? '') === 'enum' && !in_array($value, $rule['values'], true)) {
                jsonResponse(['error' => 'Invalid value for ' . $key . '.'], 400);
            }
            if (($rule['type'] ?? '') === 'string') {
                $value = trim((string) $value);
                if (strlen($value) > $rule['max_length']) {
                    jsonResponse(['error' => 'Receipt footer is too long.'], 400);
                }
            }
            if (isset($rule['min'])) {
                if (!is_numeric($value) || (float) $value < $rule['min'] || (float) $value > $rule['max']) {
                    jsonResponse(['error' => 'Invalid value for ' . $key . '.'], 400);
                }
                if (!empty($rule['integer']) && (float) $value !== (float) (int) $value) {
                    jsonResponse(['error' => $key . ' must be a whole number.'], 400);
                }
                $value = !empty($rule['integer']) ? (int) $value : (float) $value;
            }
            $updates[] = '`' . $rule['column'] . '` = ?';
            $values[] = $value;
        }
    }
    $tableRows = $body['tables'] ?? [];
    $tierRows = $body['tiers'] ?? [];
    if (!is_array($tableRows)) {
        jsonResponse(['error' => 'Table settings are invalid.'], 400);
    }
    if (!is_array($tierRows)) {
        jsonResponse(['error' => 'Loyalty tier settings are invalid.'], 400);
    }
    if (!$updates && !$tableRows && !$tierRows) {
        jsonResponse(['error' => 'No settings were provided.'], 400);
    }
    $pdo->beginTransaction();
    if ($updates) {
        $sql = 'UPDATE settings SET ' . implode(', ', $updates) . ' WHERE id = 1';
        $pdo->prepare($sql)->execute($values);
    }
    foreach ($tableRows as $table) {
        if (!is_array($table)) {
            $pdo->rollBack();
            jsonResponse(['error' => 'Table settings are invalid.'], 400);
        }
        $id = trim($table['id'] ?? '');
        $name = trim($table['name'] ?? '');
        $type = trim($table['type'] ?? '');
        $rate = $table['rate_per_min'] ?? null;
        if ($id === '' || $name === '' || strlen($name) > 60
            || !in_array($type, ['Full Snooker (12ft)', 'Pool / 8-Ball', 'Winner Stays'], true)
            || !is_numeric($rate) || (float) $rate < 0 || (float) $rate > 10000) {
            $pdo->rollBack();
            jsonResponse(['error' => 'A table name, type or rate is invalid.'], 400);
        }
        $tableCheck = $pdo->prepare('SELECT name, type, status FROM club_tables WHERE id = ? FOR UPDATE');
        $tableCheck->execute([$id]);
        $existingTable = $tableCheck->fetch();
        if (!$existingTable) {
            $pdo->rollBack();
            jsonResponse(['error' => 'A table no longer exists. Reload settings and try again.'], 409);
        }
        if ($existingTable['status'] === 'playing'
            && ($existingTable['name'] !== $name || $existingTable['type'] !== $type)) {
            $pdo->rollBack();
            jsonResponse(['error' => 'A table name or type cannot change during an active session.'], 409);
        }
        $nameCheck = $pdo->prepare('SELECT id FROM club_tables WHERE name = ? AND id <> ?');
        $nameCheck->execute([$name, $id]);
        if ($nameCheck->fetch()) {
            $pdo->rollBack();
            jsonResponse(['error' => 'Table names must be unique.'], 409);
        }
        $gameType = $type === 'Winner Stays' ? 'winner_stays' : ($type === 'Pool / 8-Ball' ? 'pool' : 'snooker');
        $stmt = $pdo->prepare(
            'UPDATE club_tables SET name = ?, type = ?, rate_per_min = ?, game_type = ? WHERE id = ?'
        );
        $stmt->execute([$name, $type, (float) $rate, $gameType, $id]);
    }
    foreach ($tierRows as $tier) {
        if (!is_array($tier)) {
            $pdo->rollBack();
            jsonResponse(['error' => 'A loyalty tier is invalid.'], 400);
        }
        $id = trim($tier['id'] ?? '');
        $threshold = $tier['min_lifetime_spend'] ?? null;
        $perks = trim($tier['perks'] ?? '');
        if ($id === '' || !is_numeric($threshold) || (float) $threshold < 0 || (float) $threshold > 100000000
            || strlen($perks) > 1000) {
            $pdo->rollBack();
            jsonResponse(['error' => 'A loyalty tier threshold or perks value is invalid.'], 400);
        }
        $stmt = $pdo->prepare('UPDATE loyalty_tiers SET min_lifetime_spend = ?, perks = ? WHERE id = ?');
        $stmt->execute([(float) $threshold, $perks, $id]);
        if ($stmt->rowCount() === 0) {
            $check = $pdo->prepare('SELECT id FROM loyalty_tiers WHERE id = ?');
            $check->execute([$id]);
            if (!$check->fetch()) {
                $pdo->rollBack();
                jsonResponse(['error' => 'A loyalty tier no longer exists. Reload settings and try again.'], 409);
            }
        }
    }
    recordAudit($pdo, 'Updated application settings', implode(', ', array_keys($body)));
    $pdo->commit();
    jsonResponse(['ok' => true]);
}

requireMethod('GET');
$stmt = $pdo->query('SELECT * FROM staff ORDER BY name ASC');
jsonResponse($stmt->fetchAll());
