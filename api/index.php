<?php
declare(strict_types=1);
require_once __DIR__ . '/lib/bootstrap.php';

ini_set('session.use_strict_mode', '1');
session_set_cookie_params([
    'httponly' => true,
    'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
    'samesite' => 'Lax',
    'path' => '/',
]);
session_start();

header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
header('X-Frame-Options: DENY');

try {
    $pdo = db();
    $method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    $path = route_path();
    $body = input();
    $query = $_GET;

    if ($method === 'GET' && $path === '/session') {
        json_response(isset($_SESSION['user']) ? public_user($_SESSION['user']) : null);
    }
    if ($method === 'GET' && $path === '/account/profile') {
        $user = require_role('customer');
        $stmt = $pdo->prepare('SELECT c.full_name, c.email, c.phone
            FROM clients c JOIN customer_accounts a ON a.client_id = c.client_id
            WHERE c.client_id = ? AND a.is_active = 1');
        $stmt->execute([$user['user_id']]);
        $profile = $stmt->fetch();
        if (!$profile) json_response(['message' => 'Customer profile not found.'], 404);
        json_response(['name' => $profile['full_name'], 'email' => $profile['email'], 'phone' => $profile['phone'] ?? '']);
    }
    if ($method === 'PATCH' && $path === '/account/profile') {
        $user = require_role('customer');
        $name = clean_string($body['name'] ?? '', 'name', 2, 100);
        if (!preg_match("/^[\\p{L}][\\p{L} .'-]*$/u", $name)) json_response(['message' => 'Enter a valid full name.', 'field' => 'name'], 422);
        $email = strtolower(trim((string)($body['email'] ?? '')));
        $phone = preg_replace('/[\\s-]/', '', trim((string)($body['phone'] ?? '')));
        $currentPassword = (string)($body['currentPassword'] ?? '');
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 100) json_response(['message' => 'Enter a valid email address.', 'field' => 'email'], 422);
        if ($phone !== '' && !preg_match('/^(\\+63|0)9[0-9]{9}$/', $phone)) json_response(['message' => 'Enter a valid Philippine mobile number.', 'field' => 'phone'], 422);

        $stmt = $pdo->prepare('SELECT password_hash FROM customer_accounts WHERE client_id = ? AND is_active = 1');
        $stmt->execute([$user['user_id']]);
        $passwordHash = $stmt->fetchColumn();
        if (!$passwordHash || !password_verify($currentPassword, $passwordHash)) {
            json_response(['message' => 'Your current password is incorrect.', 'field' => 'currentPassword'], 401);
        }
        $stmt = $pdo->prepare('SELECT client_id FROM clients WHERE email = ? AND client_id <> ? UNION
            SELECT admin_id FROM users WHERE email = ? LIMIT 1');
        $stmt->execute([$email, $user['user_id'], $email]);
        if ($stmt->fetchColumn()) json_response(['message' => 'An account with this email already exists.', 'field' => 'email'], 409);

        $pdo->beginTransaction();
        $stmt = $pdo->prepare('UPDATE clients SET full_name = ?, email = ?, phone = NULLIF(?, \'\') WHERE client_id = ?');
        $stmt->execute([$name, $email, $phone, $user['user_id']]);
        $pdo->commit();
        $_SESSION['user']['full_name'] = $name;
        $_SESSION['user']['email'] = $email;
        json_response(['name' => $name, 'email' => $email, 'phone' => $phone]);
    }
    if ($method === 'PATCH' && $path === '/account/password') {
        $user = require_role('customer');
        $currentPassword = (string)($body['currentPassword'] ?? '');
        $newPassword = (string)($body['newPassword'] ?? '');
        $stmt = $pdo->prepare('SELECT password_hash FROM customer_accounts WHERE client_id = ? AND is_active = 1');
        $stmt->execute([$user['user_id']]);
        $passwordHash = $stmt->fetchColumn();
        if (!$passwordHash || !password_verify($currentPassword, $passwordHash)) {
            json_response(['message' => 'Your current password is incorrect.', 'field' => 'currentPassword'], 401);
        }
        if (strlen($newPassword) < 8 || !preg_match('/[A-Za-z]/', $newPassword) || !preg_match('/[0-9]/', $newPassword)) {
            json_response(['message' => 'Password needs at least 8 characters, including a letter and a number.', 'field' => 'newPassword'], 422);
        }
        if (password_verify($newPassword, $passwordHash)) {
            json_response(['message' => 'Choose a password different from your current one.', 'field' => 'newPassword'], 422);
        }
        $stmt = $pdo->prepare('UPDATE customer_accounts SET password_hash = ? WHERE client_id = ?');
        $stmt->execute([password_hash($newPassword, PASSWORD_DEFAULT), $user['user_id']]);
        session_regenerate_id(true);
        json_response(['ok' => true]);
    }
    if ($method === 'POST' && $path === '/auth/register') {
        $first = clean_string($body['firstName'] ?? '', 'firstName', 2, 40);
        $last = clean_string($body['lastName'] ?? '', 'lastName', 2, 40);
        if (!preg_match("/^[\\p{L}][\\p{L} .'-]*$/u", $first) || !preg_match("/^[\\p{L}][\\p{L} .'-]*$/u", $last)) {
            json_response(['message' => 'Enter a valid name.', 'field' => 'firstName'], 422);
        }
        $name = $first . ' ' . $last;
        $email = strtolower(trim((string)($body['email'] ?? '')));
        $password = (string)($body['password'] ?? '');
        $phone = trim((string)($body['phone'] ?? ''));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 100) json_response(['message' => 'Enter a valid email address.', 'field' => 'email'], 422);
        if (strlen($password) < 8 || !preg_match('/[A-Za-z]/', $password) || !preg_match('/[0-9]/', $password)) json_response(['message' => 'Password needs at least 8 characters, including a letter and a number.', 'field' => 'password'], 422);
        if ($phone !== '' && !preg_match('/^(\\+63|0)9[0-9]{9}$/', preg_replace('/[\\s-]/', '', $phone))) json_response(['message' => 'Enter a valid Philippine mobile number.', 'field' => 'phone'], 422);
        $stmt = $pdo->prepare('SELECT admin_id FROM users WHERE email = ?');
        $stmt->execute([$email]);
        if ($stmt->fetch()) json_response(['message' => 'An account with this email already exists.', 'field' => 'email'], 409);
        $pdo->beginTransaction();
        $stmt = $pdo->prepare('SELECT client_id FROM clients WHERE email = ? FOR UPDATE');
        $stmt->execute([$email]);
        $existingClient = $stmt->fetch();
        if ($existingClient) {
            $pdo->rollBack();
            json_response([
                'message' => 'A customer record with this email cannot be claimed through self-registration. Contact the agency to verify ownership.',
                'field' => 'email',
            ], 409);
        }
        $stmt = $pdo->prepare('INSERT INTO clients (full_name, email, phone) VALUES (?, ?, ?)');
        $stmt->execute([$name, $email, preg_replace('/[\\s-]/', '', $phone)]);
        $userId = (int)$pdo->lastInsertId();
        $stmt = $pdo->prepare('INSERT INTO customer_accounts (client_id, password_hash, is_active) VALUES (?, ?, 1)');
        $stmt->execute([$userId, password_hash($password, PASSWORD_DEFAULT)]);
        $pdo->commit();
        session_regenerate_id(true);
        $_SESSION['user'] = ['user_id' => $userId, 'full_name' => $name, 'email' => $email, 'role' => 'customer'];
        json_response(public_user($_SESSION['user']), 201);
    }
    if ($method === 'POST' && $path === '/auth/login') {
        $email = strtolower(trim((string)($body['email'] ?? '')));
        $password = (string)($body['password'] ?? '');
        $role = ($body['role'] ?? '') === 'director' ? 'director' : 'customer';
        if ($role === 'director') {
            $stmt = $pdo->prepare("SELECT admin_id AS user_id, password_hash, role, username AS full_name, email
                FROM users WHERE email = ? AND is_active = 1 AND role IN ('director','super_admin') LIMIT 1");
        } else {
            $stmt = $pdo->prepare("SELECT c.client_id AS user_id, a.password_hash, 'customer' AS role,
                    c.full_name, c.email
                FROM clients c JOIN customer_accounts a ON a.client_id = c.client_id
                WHERE c.email = ? AND a.is_active = 1 LIMIT 1");
        }
        $stmt->execute([$email]);
        $account = $stmt->fetch();
        $allowed = $account && password_verify($password, $account['password_hash']);
        if (!$allowed) json_response(['message' => 'No account matches those details for this portal.'], 401);
        $name = $account['full_name'] ?: $account['email'];
        session_regenerate_id(true);
        $_SESSION['user'] = ['user_id' => (int)$account['user_id'], 'full_name' => $name, 'email' => $account['email'], 'role' => $role];
        json_response(public_user($_SESSION['user']));
    }
    if ($method === 'POST' && $path === '/auth/logout') {
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'] ?? '', (bool)$params['secure'], (bool)$params['httponly']);
        }
        session_destroy();
        json_response(['ok' => true]);
    }
    if ($method === 'GET' && $path === '/packages') {
        $session = $_SESSION['user'] ?? null;
        $isDirector = $session && in_array($session['role'], ['director', 'admin', 'super_admin'], true);
        $sql = "SELECT p.package_id, p.package_code AS code, p.name, p.duration_days, p.base_price,
            ROUND((p.peak_price - p.base_price) * 100 / NULLIF(p.base_price, 0), 2) AS peak_surcharge_pct,
            p.max_slots, p.description, p.is_active, r.name AS nation,
            LOWER(REPLACE(r.name, ' ', '-')) AS slug
            FROM tour_packages p JOIN regions r ON r.region_id = p.region_id";
        if (!$isDirector) $sql .= ' WHERE p.is_active = 1';
        $sql .= ' ORDER BY p.package_id';
        $stmt = $pdo->prepare($sql);
        $stmt->execute();
        $packages = [];
        foreach ($stmt->fetchAll() as $row) {
            $row['dur'] = (int)$row['duration_days'] . 'D' . max(0, (int)$row['duration_days'] - 1) . 'N';
            $row['base'] = (float)$row['base_price'];
            $row['peak'] = round((float)$row['base_price'] * (1 + (float)$row['peak_surcharge_pct'] / 100));
            $row['active'] = (bool)$row['is_active'];
            $slotStmt = $pdo->prepare(departure_select() . ' WHERE d.package_id = ? ORDER BY d.departure_date');
            $slotStmt->execute([$row['package_id']]);
            $row['departures'] = array_map(static fn($s) => slot_view($s, $row), $slotStmt->fetchAll());
            $packages[] = $row;
        }
        json_response($packages);
    }
    if ($method === 'GET' && $path === '/slots') {
        $sql = departure_select(true) . ' WHERE 1=1';
        $params = [];
        if (!empty($query['packageCode'])) { $sql .= ' AND p.package_code = ?'; $params[] = $query['packageCode']; }
        if (($query['upcoming'] ?? '') === '1') { $sql .= ' AND d.departure_date >= ?'; $params[] = today_manila(); }
        $sql .= ' ORDER BY p.package_code, d.departure_date';
        $stmt = $pdo->prepare($sql); $stmt->execute($params);
        json_response(array_map(static fn($s) => slot_view($s, ['code' => $s['code'], 'name' => $s['package_name'], 'base_price' => $s['base_price'], 'is_active' => $s['is_active']]), $stmt->fetchAll()));
    }
    if ($method === 'GET' && $path === '/dashboard/stats') {
        require_director();
        $stmt = $pdo->prepare("SELECT COUNT(*) AS total_bookings,
            COALESCE(SUM(status = 'pending_payment'), 0) AS pending,
            COALESCE(SUM(status IN ('confirmed','completed')), 0) AS confirmed,
            COALESCE(SUM(status = 'cancelled'), 0) AS cancelled
            FROM bookings");
        $stmt->execute();
        $stats = $stmt->fetch();
        $now = new DateTimeImmutable('now', new DateTimeZone('Asia/Manila'));
        $stmt = $pdo->prepare("SELECT COUNT(*) FROM tour_packages p
            WHERE p.is_active = 1 AND EXISTS (
                SELECT 1 FROM departure_schedules d
                WHERE d.package_id = p.package_id
                AND d.slots_remaining > 0 AND d.departure_date >= ?
                AND DATE_SUB(CONCAT(d.departure_date, ' 00:00:00'), INTERVAL 30 DAY) >= ?
            )");
        $stmt->execute([$now->format('Y-m-d'), $now->format('Y-m-d H:i:s')]);
        $activePackages = (int)$stmt->fetchColumn();
        $stmt = $pdo->prepare('SELECT COUNT(*) FROM tour_packages');
        $stmt->execute();
        $totalPackages = (int)$stmt->fetchColumn();
        $stmt = $pdo->prepare("SELECT COALESCE(SUM(amount), 0) FROM payments WHERE status = 'verified'");
        $stmt->execute();
        $revenue = (float)$stmt->fetchColumn();
        json_response([
            'totalBookings' => (int)$stats['total_bookings'],
            'pending' => (int)$stats['pending'],
            'confirmed' => (int)$stats['confirmed'],
            'cancelled' => (int)$stats['cancelled'],
            'activePackages' => $activePackages,
            'totalPackages' => $totalPackages,
            'totalRevenue' => $revenue,
            'currency' => 'PHP',
        ]);
    }
    if ($method === 'GET' && $path === '/inventory') {
        require_director();
        $stmt = $pdo->prepare(departure_select(true) . ' ORDER BY p.package_code, d.departure_date');
        $stmt->execute();
        $slots = array_map(static fn($s) => slot_view($s, [
            'code' => $s['code'],
            'name' => $s['package_name'],
            'base_price' => $s['base_price'],
            'is_active' => $s['is_active'],
        ]), $stmt->fetchAll());
        json_response($slots);
    }
    if ($method === 'POST' && $path === '/inventory') {
        require_director();
        $slot = create_departure($pdo, $body);
        json_response($slot, 201);
    }
    if ($method === 'PATCH' && preg_match('#^/inventory/([^/]+)$#', $path, $match)) {
        require_director();
        $id = filter_var(rawurldecode($match[1]), FILTER_VALIDATE_INT);
        if ($id === false || $id < 1) json_response(['message' => 'Departure not found.'], 404);
        json_response(update_departure($pdo, $id, $body));
    }
    if ($method === 'DELETE' && preg_match('#^/inventory/([^/]+)$#', $path, $match)) {
        require_director();
        $id = filter_var(rawurldecode($match[1]), FILTER_VALIDATE_INT);
        if ($id === false || $id < 1) json_response(['message' => 'Departure not found.'], 404);
        delete_departure($pdo, $id);
        json_response(['deleted' => (string)$id]);
    }
    if ($method === 'GET' && $path === '/passengers') {
        require_director();
        $sql = 'SELECT pax.passenger_id, pax.booking_id, pax.passenger_type, pax.full_name,
                pax.birthdate, pax.id_passport, pax.dietary_req, pax.emergency_contact,
                pax.emergency_phone, pax.verification_status, pax.verification_note,
                pax.reviewed_at, reviewer.username AS reviewer_name, b.invoice_reference AS invoice_ref,
                c.full_name AS customer_name, d.departure_date
            FROM passengers pax
            JOIN bookings b ON b.booking_id = pax.booking_id
            JOIN clients c ON c.client_id = b.client_id
            JOIN departure_schedules d ON d.schedule_id = b.schedule_id
            LEFT JOIN users reviewer ON reviewer.admin_id = pax.reviewed_by
            WHERE 1 = 1';
        $params = [];
        if (!empty($query['q'])) {
            $sql .= ' AND (pax.full_name LIKE ? OR b.invoice_reference LIKE ? OR c.full_name LIKE ?)';
            $term = '%' . trim((string)$query['q']) . '%';
            array_push($params, $term, $term, $term);
        }
        $sql .= ' ORDER BY pax.passenger_id';
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $passengers = array_map(static function ($p) {
            $contact = split_emergency_contact($p['emergency_contact']);
            return [
            'id' => (string)$p['passenger_id'],
            'name' => $p['full_name'],
            'type' => $p['passenger_type'],
            'bookingRef' => $p['invoice_ref'],
            'customerName' => $p['customer_name'],
            'departureDate' => $p['departure_date'],
            'dob' => $p['birthdate'],
            'idNumber' => $p['id_passport'],
            'diet' => $p['dietary_req'],
            'emergencyName' => $contact[0] ?? '',
            'emergencyPhone' => $p['emergency_phone'] ?: ($contact[1] ?? ''),
            'verificationStatus' => $p['verification_status'],
            'verificationNote' => $p['verification_note'] ?? '',
            'reviewedAt' => $p['reviewed_at'],
            'reviewedBy' => $p['reviewer_name'],
            'dobSupported' => true,
            'verificationSupported' => true,
            ];
        }, $stmt->fetchAll());
        json_response($passengers);
    }
    if ($method === 'POST' && $path === '/packages') {
        require_director();
        $package = validate_package($pdo, $body);
        $stmt = $pdo->prepare('INSERT INTO tour_packages
            (region_id, package_key, package_code, name, duration_days, base_price, peak_price, theme, max_slots, description, is_active)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 20, ?, ?)');
        $stmt->execute([
            $package['regionId'], $package['code'], $package['code'], $package['name'], $package['durationDays'],
            $package['base'], round($package['base'] * (1 + $package['peakSurcharge'] / 100), 2),
            'Expedition', 'Tour package: ' . $package['name'], $package['active'] ? 1 : 0,
        ]);
        json_response(package_view($pdo, (int)$pdo->lastInsertId()), 201);
    }
    if ($method === 'PATCH' && preg_match('#^/packages/([^/]+)$#', $path, $match)) {
        require_director();
        $code = strtoupper(rawurldecode($match[1]));
        $stmt = $pdo->prepare('SELECT package_id FROM tour_packages WHERE package_code = ?');
        $stmt->execute([$code]);
        $packageId = $stmt->fetchColumn();
        if (!$packageId) json_response(['message' => 'Package not found.'], 404);
        $body = array_merge(package_view($pdo, (int)$packageId), $body);
        $package = validate_package($pdo, $body, $code, true);
        $pdo->beginTransaction();
        $stmt = $pdo->prepare('UPDATE tour_packages
            SET region_id = ?, name = ?, duration_days = ?, base_price = ?, peak_price = ?, is_active = ?
            WHERE package_id = ?');
        $stmt->execute([
            $package['regionId'], $package['name'], $package['durationDays'], $package['base'],
            round($package['base'] * (1 + $package['peakSurcharge'] / 100), 2), $package['active'] ? 1 : 0, $packageId,
        ]);
        $stmt = $pdo->prepare('UPDATE departure_schedules SET surcharge_pct = ?
            WHERE package_id = ? AND is_peak_season = 1 AND departure_date >= ?');
        $stmt->execute([$package['peakSurcharge'], $packageId, today_manila()]);
        $scheduleStmt = $pdo->prepare('SELECT schedule_id, departure_date FROM departure_schedules
            WHERE package_id = ? AND departure_date >= ?');
        $scheduleStmt->execute([$packageId, today_manila()]);
        $updateReturnDate = $pdo->prepare('UPDATE departure_schedules SET return_date = ? WHERE schedule_id = ?');
        foreach ($scheduleStmt->fetchAll() as $schedule) {
            $returnDate = (new DateTimeImmutable($schedule['departure_date'], new DateTimeZone('Asia/Manila')))
                ->modify('+' . max(0, $package['durationDays'] - 1) . ' days')->format('Y-m-d');
            $updateReturnDate->execute([$returnDate, $schedule['schedule_id']]);
        }
        $pdo->commit();
        json_response(package_view($pdo, (int)$packageId));
    }
    if ($method === 'DELETE' && preg_match('#^/packages/([^/]+)$#', $path, $match)) {
        require_director();
        $code = strtoupper(rawurldecode($match[1]));
        $pdo->beginTransaction();
        $stmt = $pdo->prepare('SELECT package_id FROM tour_packages WHERE package_code = ? FOR UPDATE');
        $stmt->execute([$code]);
        $packageId = $stmt->fetchColumn();
        if (!$packageId) {
            $pdo->rollBack();
            json_response(['message' => 'Package not found.'], 404);
        }
        $stmt = $pdo->prepare("SELECT COUNT(*) FROM bookings b
            JOIN departure_schedules d ON d.schedule_id = b.schedule_id
            WHERE d.package_id = ? AND b.status <> 'cancelled'");
        $stmt->execute([$packageId]);
        if ((int)$stmt->fetchColumn() > 0) {
            $pdo->rollBack();
            json_response(['message' => 'This package has active bookings. Deactivate it instead.'], 409);
        }
        $stmt = $pdo->prepare("DELETE b FROM bookings b JOIN departure_schedules d ON d.schedule_id = b.schedule_id
            WHERE d.package_id = ? AND b.status = 'cancelled'");
        $stmt->execute([$packageId]);
        $stmt = $pdo->prepare('DELETE FROM departure_schedules WHERE package_id = ?');
        $stmt->execute([$packageId]);
        $stmt = $pdo->prepare('DELETE FROM tour_packages WHERE package_id = ?');
        $stmt->execute([$packageId]);
        $pdo->commit();
        json_response(['deleted' => $code]);
    }
    if ($method === 'POST' && $path === '/inquiries') {
        $first = clean_string($body['firstName'] ?? '', 'firstName', 2, 40);
        $last = clean_string($body['lastName'] ?? '', 'lastName', 2, 40);
        $email = strtolower(trim((string)($body['email'] ?? '')));
        $nation = trim((string)($body['nation'] ?? ''));
        $message = clean_string($body['message'] ?? '', 'message', 10, 1000);
        if (!preg_match("/^[\\p{L}][\\p{L} .'-]*$/u", $first) || !preg_match("/^[\\p{L}][\\p{L} .'-]*$/u", $last)) {
            json_response(['message' => 'Enter a valid name.', 'field' => 'firstName'], 422);
        }
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 100) {
            json_response(['message' => 'Enter a valid email address.', 'field' => 'email'], 422);
        }
        $regionStmt = $pdo->prepare('SELECT region_id FROM regions WHERE name = ?');
        $regionStmt->execute([$nation]);
        $regionId = $regionStmt->fetchColumn();
        if (!$regionId) json_response(['message' => 'Choose a destination.', 'field' => 'nation'], 422);
        $clientId = null;
        if (isset($_SESSION['user']) && $_SESSION['user']['role'] === 'customer') {
            $clientStmt = $pdo->prepare('SELECT client_id FROM clients WHERE client_id = ?');
            $clientStmt->execute([$_SESSION['user']['user_id']]);
            $clientId = $clientStmt->fetchColumn() ?: null;
            if (!$clientId) json_response(['message' => 'Customer profile not found.'], 404);
        } else {
            $clientStmt = $pdo->prepare('SELECT client_id FROM clients WHERE email = ?');
            $clientStmt->execute([$email]);
            $clientId = $clientStmt->fetchColumn();
            if (!$clientId) {
                $clientStmt = $pdo->prepare('INSERT INTO clients (full_name, email) VALUES (?, ?)');
                $clientStmt->execute([$first . ' ' . $last, $email]);
                $clientId = (int)$pdo->lastInsertId();
            }
        }
        $contact = "Name: {$first} {$last}\nEmail: {$email}\n\nMessage:\n{$message}";
        $stmt = $pdo->prepare('INSERT INTO inquiries (client_id, region_id, message) VALUES (?, ?, ?)');
        $stmt->execute([$clientId, $regionId, $contact]);
        json_response(['id' => (int)$pdo->lastInsertId(), 'status' => 'new'], 201);
    }
    if ($method === 'GET' && $path === '/inquiries') {
        require_director();
        $stmt = $pdo->prepare('SELECT i.inquiry_id, i.message, i.status, i.submitted_at,
                c.full_name AS client_name, c.email AS client_email, r.name AS region_name
            FROM inquiries i
            LEFT JOIN clients c ON c.client_id = i.client_id
            LEFT JOIN regions r ON r.region_id = i.region_id
            ORDER BY i.submitted_at DESC, i.inquiry_id DESC');
        $stmt->execute();
        $inquiries = [];
        foreach ($stmt->fetchAll() as $row) {
            $message = (string)$row['message'];
            $contactName = (string)($row['client_name'] ?? '');
            $email = (string)($row['client_email'] ?? '');
            if (preg_match('/\AName: ([^\r\n]*)\r?\nEmail: ([^\r\n]*)\r?\n\r?\nMessage:\r?\n/', $message, $contact)) {
                $contactName = $contact[1];
                $email = $contact[2];
                $message = substr($message, strlen($contact[0]));
            }
            $inquiries[] = [
                'id' => (int)$row['inquiry_id'],
                'contactName' => $contactName,
                'email' => $email,
                'nation' => $row['region_name'] ?? 'Unknown destination',
                'message' => $message,
                'status' => $row['status'],
                'submittedAt' => $row['submitted_at'],
            ];
        }
        json_response($inquiries);
    }
    if ($method === 'GET' && ($path === '/bookings' || preg_match('#^/bookings/([^/]+)$#', $path, $match))) {
        $session = require_role();
        if ($session['role'] !== 'customer') $session = require_director();
        $ref = $match[1] ?? null;
        if ($ref !== null) {
            $booking = get_booking($pdo, rawurldecode($ref));
            if (!$booking || ($session['role'] === 'customer' && (int)$booking['user_id'] !== (int)$session['user_id'])) json_response(['message' => 'Booking not found.'], 404);
            json_response(booking_view($pdo, $booking, true));
        }
        $sql = booking_select(); $where = []; $params = [];
        if ($session['role'] === 'customer') { $where[] = 'c.client_id = ?'; $params[] = $session['user_id']; }
        if ($session['role'] !== 'customer' && !empty($query['status'])) {
            $where[] = $query['status'] === 'pending' ? "b.status = 'pending_payment'" : 'b.status = ?';
            if ($query['status'] !== 'pending') $params[] = $query['status'];
        }
        if ($session['role'] !== 'customer' && !empty($query['nation'])) { $where[] = 'r.name = ?'; $params[] = $query['nation']; }
        if ($session['role'] !== 'customer' && !empty($query['q'])) { $where[] = '(b.invoice_reference LIKE ? OR c.full_name LIKE ? OR c.email LIKE ?)'; $like = '%' . $query['q'] . '%'; array_push($params, $like, $like, $like); }
        if ($where) $sql .= ' WHERE ' . implode(' AND ', $where);
        $sql .= ' ORDER BY b.created_at DESC';
        $stmt = $pdo->prepare($sql); $stmt->execute($params);
        json_response(array_map(static fn($b) => booking_view($pdo, $b), $stmt->fetchAll()));
    }
    if ($method === 'PATCH' && preg_match('#^/bookings/([^/]+)$#', $path, $match)) {
        $director = require_director();
        $reference = rawurldecode($match[1]);
        $booking = get_booking($pdo, $reference);
        if (!$booking) json_response(['message' => 'Booking not found.'], 404);
        $sets = [];
        $params = [];
        if (array_key_exists('status', $body)) {
            if (!in_array($body['status'], ['pending', 'confirmed', 'cancelled'], true)) {
                json_response(['message' => 'Invalid booking status.', 'field' => 'status'], 422);
            }
            $sets[] = 'status = ?';
            $params[] = $body['status'] === 'pending' ? 'pending_payment' : $body['status'];
        }
        if (!$sets && !array_key_exists('paymentStatus', $body)) {
            json_response(['message' => 'Provide a booking status or payment status to update.'], 422);
        }
        if (($body['paymentStatus'] ?? null) === 'refunded') {
            json_response(['message' => 'The current payment schema does not record refunds.'], 422);
        }
        $pdo->beginTransaction();
        if ($sets) {
            $nextStatus = $body['status'];
            $wasCancelled = $booking['status'] === 'cancelled';
            $willBeCancelled = $nextStatus === 'cancelled';
            $seats = (int)$booking['num_adults'] + (int)$booking['num_children'];
            if ($seats > 0 && !$wasCancelled && $willBeCancelled) {
                $stmt = $pdo->prepare('UPDATE departure_schedules SET slots_remaining = slots_remaining + ? WHERE schedule_id = ?');
                $stmt->execute([$seats, $booking['schedule_id']]);
            } elseif ($seats > 0 && $wasCancelled && !$willBeCancelled) {
                $stmt = $pdo->prepare('UPDATE departure_schedules SET slots_remaining = slots_remaining - ?
                    WHERE schedule_id = ? AND slots_remaining >= ?');
                $stmt->execute([$seats, $booking['schedule_id'], $seats]);
                if ($stmt->rowCount() !== 1) {
                    $pdo->rollBack();
                    json_response(['message' => 'There are not enough seats to reopen this booking.'], 409);
                }
            }
            $sets[] = 'processed_by = ?';
            $params[] = $director['user_id'];
            $params[] = $booking['booking_id'];
            $stmt = $pdo->prepare('UPDATE bookings SET ' . implode(', ', $sets) . ' WHERE booking_id = ?');
            $stmt->execute($params);
        }
        if (array_key_exists('paymentStatus', $body)) {
            if (!in_array($body['paymentStatus'], ['unpaid', 'deposit', 'paid', 'refunded'], true)) {
                $pdo->rollBack();
                json_response(['message' => 'Invalid payment status.', 'field' => 'paymentStatus'], 422);
            }
            set_booking_payment_status($pdo, $booking, $body['paymentStatus'], (int)$director['user_id']);
        }
        $pdo->commit();
        json_response(booking_view($pdo, get_booking($pdo, $reference)));
    }
    if ($method === 'POST' && $path === '/bookings/lookup') {
        $reference = strtoupper(trim((string)($body['reference'] ?? '')));
        $email = strtolower(trim((string)($body['email'] ?? '')));
        if ($reference === '' || strlen($reference) > 30 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            json_response(['message' => 'Enter a booking reference and valid booking email.'], 422);
        }
        $stmt = $pdo->prepare(booking_select() . ' WHERE UPPER(b.invoice_reference) = ? AND LOWER(c.email) = ? LIMIT 1');
        $stmt->execute([$reference, $email]);
        $booking = $stmt->fetch();
        if (!$booking) json_response(['message' => 'No booking matched those details. Check the reference and booking email.'], 404);
        $view = booking_view($pdo, $booking);
        json_response([
            'ref' => $view['ref'],
            'invoice' => $view['invoice'],
            'packageName' => $view['packageName'],
            'nation' => $view['nation'],
            'departureDate' => $view['departureDate'],
            'status' => $view['status'],
            'paymentStatus' => $view['paymentStatus'],
            'total' => $view['total'],
            'amountPaid' => $view['amountPaid'],
            'balance' => $view['balance'],
            'deadlines' => ['balanceDue' => $view['deadlines']['balanceDue']],
        ]);
    }
    if ($method === 'POST' && $path === '/bookings') {
        $session = require_role('customer'); $adults = body_int($body, 'adults', 1, 20);
        $children = body_int($body, 'children', 0, 20); $infants = body_int($body, 'infants', 0, 20);
        if ($adults + $children + $infants > 20) json_response(['message' => 'A booking can have up to 20 travelers.', 'field' => 'adults'], 422);
        $tierPrices = ['standard' => 0.0, 'comfort' => 1800.0, 'premium' => 3500.0];
        $tier = (string)($body['tier'] ?? 'standard');
        if (!array_key_exists($tier, $tierPrices)) json_response(['message' => 'Choose an available package tier.', 'field' => 'tier'], 422);
        $databaseTier = $tier;
        $plan = (string)($body['paymentPlan'] ?? 'full');
        if (!in_array($plan, ['full', 'deposit', 'split'], true)) json_response(['message' => 'Choose a payment plan.', 'field' => 'paymentPlan'], 422);
        $method = (string)($body['paymentMethod'] ?? 'gcash');
        $paymentMethods = ['gcash' => 'gcash', 'maya' => 'maya', 'card' => 'card', 'bank_transfer' => 'manual_proof'];
        if (!isset($paymentMethods[$method])) json_response(['message' => 'Choose an available payment method.', 'field' => 'paymentMethod'], 422);
        $pdo->beginTransaction();
        $stmt = $pdo->prepare(departure_select(true) . "
            WHERE p.package_code = ? AND d.schedule_id = ? AND p.is_active = 1 FOR UPDATE");
        $stmt->execute([(string)($body['packageCode'] ?? ''), (int)($body['slotId'] ?? 0)]);
        $slot = $stmt->fetch();
        if (!$slot || $slot['status'] !== 'open' || $slot['departure_date'] < today_manila() || !deadline_is_open($slot['booking_deadline'])) { $pdo->rollBack(); json_response(['message' => 'This departure is closed for booking.', 'field' => 'slotId'], 422); }
        $seats = $adults + $children;
        if ($seats > (int)$slot['slots_remaining']) { $pdo->rollBack(); json_response(['message' => 'There are not enough seats left on this departure.', 'field' => 'adults'], 409); }
        $fare = (float)$slot['base_price'] * (1 + (float)$slot['surcharge_pct'] / 100) + $tierPrices[$tier];
        $addons = ['airport' => ['Airport transfers', 600], 'extra-night' => ['Extra night stay', 1900], 'single-occupancy' => ['Single-occupancy supplement', 1500]];
        $requested = is_array($body['addons'] ?? null) ? array_values(array_unique($body['addons'])) : [];
        foreach ($requested as $code) if (!isset($addons[$code])) { $pdo->rollBack(); json_response(['message' => 'An add-on is not available.', 'field' => 'addons'], 422); }
        $addonTotal = array_sum(array_map(static fn($code) => $addons[$code][1], $requested));
        $childFare = round($fare * .75, 2);
        $total = $fare * $adults + $childFare * $children + $addonTotal;
        $clientId = (int)$session['user_id'];
        $reference = 'SNE-' . date('ymd') . '-' . strtoupper(bin2hex(random_bytes(4)));
        $deadline = (new DateTimeImmutable($slot['departure_date'], new DateTimeZone('Asia/Manila')))->modify('-30 days')->format('Y-m-d H:i:s');
        $dueNow = $plan === 'deposit' ? min(5000, $total) : ($plan === 'split' ? ceil($total / 3) : $total);
        $stmt = $pdo->prepare("INSERT INTO bookings
            (booking_reference, client_id, schedule_id, package_tier, payment_plan, num_adults, num_children,
             num_infants, add_ons, total_price, amount_due, balance_due, invoice_reference, payment_deadline, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_payment')");
        $stmt->execute([
            $reference, $clientId, $slot['schedule_id'], $databaseTier, $plan, $adults, $children, $infants,
            json_encode($requested, JSON_THROW_ON_ERROR), $total, $dueNow, max(0, $total - $dueNow),
            $reference, $deadline,
        ]);
        $bookingId = (int)$pdo->lastInsertId();
        $line = $pdo->prepare('INSERT INTO booking_items (booking_id, description, quantity, unit_price, line_total) VALUES (?, ?, ?, ?, ?)');
        $line->execute([$bookingId, $slot['package_code'] . ' ' . ucfirst($tier) . ' departure ' . $slot['departure_date'], $adults, $fare, $adults * $fare]);
        if ($children > 0) $line->execute([$bookingId, $slot['package_code'] . ' child fare', $children, $childFare, $children * $childFare]);
        foreach ($requested as $code) $line->execute([$bookingId, 'Add-on: ' . $addons[$code][0], 1, $addons[$code][1], $addons[$code][1]]);
        $payment = $pdo->prepare("INSERT INTO payments (booking_id, method, amount, status) VALUES (?, ?, ?, 'pending')");
        $payment->execute([$bookingId, $paymentMethods[$method], $dueNow]);
        $passengers = is_array($body['passengers'] ?? null) ? $body['passengers'] : [];
        $types = array_merge(array_fill(0, $adults, 'adult'), array_fill(0, $children, 'child'), array_fill(0, $infants, 'infant'));
        if (count($passengers) !== count($types)) {
            $pdo->rollBack();
            json_response(['message' => 'Enter details for every traveler.', 'field' => 'passengers'], 422);
        }
        $passengerInsert = $pdo->prepare('INSERT INTO passengers
            (booking_id, passenger_type, full_name, birthdate, id_passport, dietary_req, emergency_contact, emergency_phone)
            VALUES (?, ?, ?, NULLIF(?, \'\'), NULLIF(?, \'\'), NULLIF(?, \'\'), NULLIF(?, \'\'), NULLIF(?, \'\'))');
        foreach ($types as $i => $type) {
            $person = is_array($passengers[$i]) ? $passengers[$i] : [];
            $fullName = trim((string)($person['name'] ?? trim(($person['firstName'] ?? '') . ' ' . ($person['lastName'] ?? ''))));
            if ($fullName === '' || mb_strlen($fullName) > 100 || !preg_match("/^[\\p{L}][\\p{L} .'-]*$/u", $fullName)) {
                $pdo->rollBack();
                json_response(['message' => 'Enter a valid first and last name for every traveler.', 'field' => 'passengers'], 422);
            }
            $dob = trim((string)($person['dob'] ?? ''));
            $dobDate = $dob === '' ? null : DateTimeImmutable::createFromFormat('!Y-m-d', $dob, new DateTimeZone('Asia/Manila'));
            if ($dob !== '' && (!$dobDate || $dobDate->format('Y-m-d') !== $dob || $dob > today_manila())) {
                $pdo->rollBack();
                json_response(['message' => 'Enter a valid date of birth that is not in the future.', 'field' => 'passengers'], 422);
            }
            $idNumber = trim((string)($person['idNumber'] ?? ''));
            $diet = trim((string)($person['diet'] ?? ''));
            $emergencyName = trim((string)($person['emergencyName'] ?? ''));
            $emergencyPhone = trim((string)($person['emergencyPhone'] ?? ''));
            if (mb_strlen($idNumber) > 50 || mb_strlen($diet) > 200 || mb_strlen($emergencyName) > 80 || mb_strlen($emergencyPhone) > 30) {
                $pdo->rollBack();
                json_response(['message' => 'Passenger details exceed the allowed length.', 'field' => 'passengers'], 422);
            }
            if (($idNumber !== '' && !preg_match('/^[A-Za-z0-9-]{4,30}$/', $idNumber)) ||
                ($emergencyName !== '' && !preg_match("/^[\\p{L}][\\p{L} .'-]*$/u", $emergencyName)) ||
                ($emergencyPhone !== '' && !preg_match('/^\\+?[0-9 ()-]{7,30}$/', $emergencyPhone))) {
                $pdo->rollBack();
                json_response(['message' => 'Check the ID and emergency-contact details for each traveler.', 'field' => 'passengers'], 422);
            }
            if ($i === 0 && (
                !preg_match('/^[A-Za-z0-9-]{4,30}$/', $idNumber) ||
                $emergencyName === '' ||
                !preg_match('/^\\+?[0-9 ()-]{7,30}$/', $emergencyPhone)
            )) {
                $pdo->rollBack();
                json_response(['message' => 'Provide the lead traveler’s ID/passport and emergency contact.', 'field' => 'passengers'], 422);
            }
            $passengerInsert->execute([
                $bookingId, $type, $fullName, $dob, $idNumber, $diet, $emergencyName, $emergencyPhone,
            ]);
        }
        $update = $pdo->prepare('UPDATE departure_schedules SET slots_remaining = slots_remaining - ? WHERE schedule_id = ? AND slots_remaining >= ?');
        $update->execute([$seats, $slot['schedule_id'], $seats]);
        if ($update->rowCount() !== 1) { $pdo->rollBack(); json_response(['message' => 'There are not enough seats left on this departure.'], 409); }
        $pdo->commit();
        json_response(booking_view($pdo, get_booking($pdo, $reference), true), 201);
    }
    if ($method === 'PATCH' && preg_match('#^/passengers/([^/]+)/verification$#', $path, $match)) {
        $director = require_director();
        $id = filter_var(rawurldecode($match[1]), FILTER_VALIDATE_INT);
        if ($id === false || $id < 1) json_response(['message' => 'Passenger record not found.'], 404);
        $status = (string)($body['status'] ?? '');
        $note = trim((string)($body['note'] ?? ''));
        if (!in_array($status, ['pending', 'verified', 'needs_review'], true)) {
            json_response(['message' => 'Choose a valid verification status.', 'field' => 'status'], 422);
        }
        if (mb_strlen($note) > 500) json_response(['message' => 'Keep the review note under 500 characters.', 'field' => 'note'], 422);
        if ($status === 'needs_review' && $note === '') {
            json_response(['message' => 'Explain what needs correction.', 'field' => 'note'], 422);
        }
        $reviewedAt = $status === 'pending'
            ? null
            : (new DateTimeImmutable('now', new DateTimeZone('Asia/Manila')))->format('Y-m-d H:i:s');
        $reviewedBy = $status === 'pending' ? null : (int)$director['user_id'];
        $stmt = $pdo->prepare('UPDATE passengers SET verification_status = ?, verification_note = NULLIF(?, \'\'),
            reviewed_at = ?, reviewed_by = ? WHERE passenger_id = ?');
        $stmt->execute([$status, $note, $reviewedAt, $reviewedBy, $id]);
        if ($stmt->rowCount() === 0) {
            $stmt = $pdo->prepare('SELECT passenger_id FROM passengers WHERE passenger_id = ?');
            $stmt->execute([$id]);
            if (!$stmt->fetchColumn()) json_response(['message' => 'Passenger record not found.'], 404);
        }
        $stmt = $pdo->prepare('SELECT pax.verification_status, pax.verification_note,
                pax.reviewed_at, reviewer.username AS reviewer_name
            FROM passengers pax
            LEFT JOIN users reviewer ON reviewer.admin_id = pax.reviewed_by
            WHERE pax.passenger_id = ?');
        $stmt->execute([$id]);
        $review = $stmt->fetch();
        json_response([
            'verificationStatus' => $review['verification_status'],
            'verificationNote' => $review['verification_note'] ?? '',
            'reviewedAt' => $review['reviewed_at'],
            'reviewedBy' => $review['reviewer_name'],
        ]);
    }
    if ($method === 'PATCH' && preg_match('#^/passengers/([^/]+)$#', $path, $match)) {
        $session = require_role(); $id = filter_var(rawurldecode($match[1]), FILTER_VALIDATE_INT);
        if ($session['role'] !== 'customer') $session = require_director();
        if ($id === false || $id < 1) json_response(['message' => 'Passenger record not found.'], 404);
        $stmt = $pdo->prepare(booking_select() . ' JOIN passengers pax ON pax.booking_id = b.booking_id WHERE pax.passenger_id = ?');
        $stmt->execute([$id]); $booking = $stmt->fetch();
        if (!$booking || ($session['role'] === 'customer' && (int)$booking['user_id'] !== (int)$session['user_id'])) json_response(['message' => 'Passenger record not found.'], 404);
        if ($session['role'] === 'customer' && (new DateTimeImmutable('now', new DateTimeZone('Asia/Manila'))) >= (new DateTimeImmutable($booking['departure_date'], new DateTimeZone('Asia/Manila')))->modify('-7 days')) json_response(['message' => 'Passenger details are locked within 7 days of departure.'], 409);
        $fullName = clean_string($body['name'] ?? trim((string)($body['firstName'] ?? '') . ' ' . (string)($body['lastName'] ?? '')), 'name', 2, 100);
        $dob = trim((string)($body['dob'] ?? '')); $passport = trim((string)($body['idNumber'] ?? ''));
        $emergencyName = trim((string)($body['emergencyName'] ?? ''));
        $emergencyPhone = trim((string)($body['emergencyPhone'] ?? ''));
        $dobDate = $dob === '' ? null : DateTimeImmutable::createFromFormat('!Y-m-d', $dob, new DateTimeZone('Asia/Manila'));
        if ($dob !== '' && (!$dobDate || $dobDate->format('Y-m-d') !== $dob || $dob > today_manila())) {
            json_response(['message' => 'Enter a valid date of birth that is not in the future.', 'field' => 'dob'], 422);
        }
        if ($passport !== '' && !preg_match('/^[A-Za-z0-9-]{4,30}$/', $passport)) json_response(['message' => 'ID or passport number should be 4 to 30 letters or digits.', 'field' => 'idNumber'], 422);
        if (mb_strlen($emergencyName) > 80) json_response(['message' => 'Emergency contact name is too long.', 'field' => 'emergencyName'], 422);
        if ($emergencyPhone !== '' && !preg_match('/^\\+?[0-9 ()-]{7,30}$/', $emergencyPhone)) json_response(['message' => 'Enter a valid emergency contact number.', 'field' => 'emergencyPhone'], 422);
        if ($emergencyName !== '' && !preg_match("/^[\\p{L}][\\p{L} .'-]*$/u", $emergencyName)) json_response(['message' => 'Enter a valid emergency contact name.', 'field' => 'emergencyName'], 422);
        $diet = trim((string)($body['diet'] ?? ''));
        if (mb_strlen($diet) > 200) json_response(['message' => 'Keep dietary notes under 200 characters.', 'field' => 'diet'], 422);
        $stmt = $pdo->prepare('UPDATE passengers SET full_name = ?, birthdate = NULLIF(?, \'\'),
            id_passport = NULLIF(?, \'\'), dietary_req = NULLIF(?, \'\'),
            emergency_contact = NULLIF(?, \'\'), emergency_phone = NULLIF(?, \'\'),
            verification_status = \'pending\', verification_note = NULL, reviewed_at = NULL, reviewed_by = NULL
            WHERE passenger_id = ?');
        $stmt->execute([$fullName, $dob, $passport, $diet, $emergencyName, $emergencyPhone, $id]);
        $stmt = $pdo->prepare('SELECT passenger_id, full_name, passenger_type, birthdate, id_passport,
            dietary_req, emergency_contact, emergency_phone, verification_status, verification_note
            FROM passengers WHERE passenger_id = ?');
        $stmt->execute([$id]); $p = $stmt->fetch();
        $contactParts = split_emergency_contact($p['emergency_contact']);
        json_response([
            'id' => (string)$p['passenger_id'], 'name' => $p['full_name'], 'type' => $p['passenger_type'], 'dob' => $p['birthdate'],
            'idNumber' => $p['id_passport'], 'diet' => $p['dietary_req'],
            'emergencyName' => $contactParts[0] ?? '',
            'emergencyPhone' => $p['emergency_phone'] ?: ($contactParts[1] ?? ''),
            'verificationStatus' => $p['verification_status'], 'verificationNote' => $p['verification_note'] ?? '',
            'dobSupported' => true, 'verificationSupported' => true,
        ]);
    }
    if ($method === 'DELETE' && preg_match('#^/passengers/([^/]+)$#', $path, $match)) {
        require_director();
        $id = filter_var(rawurldecode($match[1]), FILTER_VALIDATE_INT);
        if ($id === false || $id < 1) json_response(['message' => 'Passenger record not found.'], 404);
        $stmt = $pdo->prepare('DELETE FROM passengers WHERE passenger_id = ?');
        $stmt->execute([$id]);
        if ($stmt->rowCount() !== 1) json_response(['message' => 'Passenger record not found.'], 404);
        json_response(['deleted' => (string)$id]);
    }
    json_response(['message' => 'Not found.'], 404);
} catch (PDOException $e) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    error_log('[SNE API] ' . $e->getMessage());
    json_response(['message' => 'A database error occurred. Check the local database setup.'], 500);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    error_log('[SNE API] ' . $e->getMessage());
    json_response(['message' => 'Something went wrong. Please try again.'], 500);
}

function validate_package(PDO $pdo, array $body, ?string $code = null, bool $updating = false): array
{
    $code = $code ?? strtoupper(trim((string)($body['code'] ?? '')));
    if (!preg_match('/^[A-Z]{4}-\d{2}$/', $code)) {
        json_response(['message' => 'Use a package code like MOND-08.', 'field' => 'code'], 422);
    }
    if ($code !== strtoupper(trim((string)($body['code'] ?? $code)))) {
        json_response(['message' => 'Package code cannot be changed.', 'field' => 'code'], 422);
    }

    $nation = clean_string($body['nation'] ?? '', 'nation', 2, 30);
    $regionStmt = $pdo->prepare('SELECT region_id FROM regions WHERE LOWER(name) = LOWER(?)');
    $regionStmt->execute([$nation]);
    $regionId = $regionStmt->fetchColumn();
    if (!$regionId) json_response(['message' => 'Choose one of the seven supported nations.', 'field' => 'nation'], 422);

    $name = clean_string($body['name'] ?? '', 'name', 5, 100);
    $duration = strtoupper(trim((string)($body['dur'] ?? '')));
    if (!preg_match('/^(\d{1,2})D\d{1,2}N$/', $duration, $durationMatch)) {
        json_response(['message' => 'Duration should look like 4D3N.', 'field' => 'dur'], 422);
    }
    $durationDays = (int)$durationMatch[1];
    if ($durationDays < 1 || $durationDays > 30) {
        json_response(['message' => 'Duration must be between 1 and 30 days.', 'field' => 'dur'], 422);
    }

    $base = filter_var($body['base'] ?? null, FILTER_VALIDATE_INT);
    $peak = filter_var($body['peak'] ?? null, FILTER_VALIDATE_INT);
    if ($base === false || $base < 1000 || $base > 1000000) {
        json_response(['message' => 'Regular price must be a whole number from 1,000 to 1,000,000.', 'field' => 'base'], 422);
    }
    if ($peak === false || $peak < $base || $peak > 1000000) {
        json_response(['message' => 'Peak price must be a whole number at least the regular price.', 'field' => 'peak'], 422);
    }
    $peakSurcharge = round(($peak - $base) * 100 / $base, 2);
    if ($peakSurcharge > 999.99) {
        json_response(['message' => 'Peak price cannot exceed 11 times the regular price.', 'field' => 'peak'], 422);
    }

    $active = body_boolean($body['active'] ?? true, 'active');
    $stmt = $pdo->prepare('SELECT package_id FROM tour_packages WHERE package_code = ?');
    $stmt->execute([$code]);
    if ($stmt->fetchColumn() && !$updating) {
        json_response(['message' => 'A package with this code already exists.', 'field' => 'code'], 409);
    }

    return [
        'code' => $code,
        'regionId' => (int)$regionId,
        'name' => $name,
        'durationDays' => $durationDays,
        'base' => $base,
        'peakSurcharge' => $peakSurcharge,
        'active' => $active,
    ];
}

function body_boolean(mixed $value, string $field): bool
{
    if (is_bool($value)) return $value;
    if ($value === 1 || $value === '1') return true;
    if ($value === 0 || $value === '0') return false;
    json_response(['message' => 'Choose a valid value.', 'field' => $field], 422);
}

function package_view(PDO $pdo, int $packageId): array
{
    $stmt = $pdo->prepare("SELECT p.package_id, p.package_code AS code, p.name, p.duration_days,
        p.base_price, ROUND((p.peak_price - p.base_price) * 100 / NULLIF(p.base_price, 0), 2) AS peak_surcharge_pct,
        p.max_slots, p.description, p.is_active,
        r.name AS nation, LOWER(REPLACE(r.name, ' ', '-')) AS slug
        FROM tour_packages p JOIN regions r ON r.region_id = p.region_id WHERE p.package_id = ?");
    $stmt->execute([$packageId]);
    $package = $stmt->fetch();
    if (!$package) json_response(['message' => 'Package not found.'], 404);
    $package['dur'] = (int)$package['duration_days'] . 'D' . max(0, (int)$package['duration_days'] - 1) . 'N';
    $package['base'] = (float)$package['base_price'];
    $package['peak'] = round((float)$package['base_price'] * (1 + (float)$package['peak_surcharge_pct'] / 100));
    $package['active'] = (bool)$package['is_active'];
    $stmt = $pdo->prepare(departure_select() . ' WHERE d.package_id = ? ORDER BY d.departure_date');
    $stmt->execute([$packageId]);
    $package['departures'] = array_map(static fn($slot) => slot_view($slot, $package), $stmt->fetchAll());
    return $package;
}

function valid_iso_date(mixed $value, string $field): string
{
    $value = trim((string)$value);
    $date = DateTimeImmutable::createFromFormat('!Y-m-d', $value);
    if (!$date || $date->format('Y-m-d') !== $value) {
        json_response(['message' => 'Enter a valid date.', 'field' => $field], 422);
    }
    return $value;
}

function create_departure(PDO $pdo, array $body): array
{
    $code = strtoupper(trim((string)($body['packageCode'] ?? '')));
    $stmt = $pdo->prepare('SELECT package_id, package_code, name, duration_days, base_price,
        ROUND((peak_price - base_price) * 100 / NULLIF(base_price, 0), 2) AS peak_surcharge_pct,
        is_active FROM tour_packages WHERE package_code = ?');
    $stmt->execute([$code]);
    $package = $stmt->fetch();
    if (!$package) json_response(['message' => 'Choose a package.', 'field' => 'packageCode'], 422);

    $departureDate = valid_iso_date($body['date'] ?? '', 'date');
    if ($departureDate < today_manila()) json_response(['message' => 'The departure date cannot be in the past.', 'field' => 'date'], 422);
    $season = $body['season'] ?? 'Regular';
    if (!in_array($season, ['Regular', 'Peak'], true)) json_response(['message' => 'Choose a valid season.', 'field' => 'season'], 422);
    $capacity = body_int($body, 'capacity', 1, 200);
    $active = body_boolean($body['active'] ?? true, 'active');
    if (!$active) json_response(['message' => 'The current departure schema has no active-state field.', 'field' => 'active'], 422);
    $stmt = $pdo->prepare('SELECT 1 FROM departure_schedules WHERE package_id = ? AND departure_date = ?');
    $stmt->execute([$package['package_id'], $departureDate]);
    if ($stmt->fetchColumn()) json_response(['message' => 'A departure for this package on that date already exists.', 'field' => 'date'], 409);

    $date = new DateTimeImmutable($departureDate, new DateTimeZone('Asia/Manila'));
    $returnDate = $date->modify('+' . max(0, (int)$package['duration_days'] - 1) . ' days')->format('Y-m-d');
    $surcharge = $season === 'Peak' ? (float)$package['peak_surcharge_pct'] : 0;
    $stmt = $pdo->prepare('INSERT INTO departure_schedules
        (package_id, departure_date, return_date, slots_remaining, is_peak_season, surcharge_pct)
        VALUES (?, ?, ?, ?, ?, ?)');
    $stmt->execute([
        $package['package_id'], $departureDate, $returnDate, $capacity,
        $season === 'Peak' ? 1 : 0, $surcharge,
    ]);
    $slotId = (int)$pdo->lastInsertId();
    $slotStmt = $pdo->prepare(departure_select(true) . ' WHERE d.schedule_id = ?');
    $slotStmt->execute([$slotId]);
    $slot = $slotStmt->fetch();
    return slot_view($slot, [
        'code' => $slot['code'],
        'name' => $slot['package_name'],
        'base_price' => $slot['base_price'],
        'is_active' => $slot['is_active'],
    ]);
}

function update_departure(PDO $pdo, int $scheduleId, array $body): array
{
    $requestedSeason = $body['season'] ?? null;
    if ($requestedSeason !== null && !in_array($requestedSeason, ['Regular', 'Peak'], true)) {
        json_response(['message' => 'Choose a valid season.', 'field' => 'season'], 422);
    }
    $requestedCapacity = array_key_exists('capacity', $body)
        ? body_int($body, 'capacity', 1, 200)
        : null;
    $requestedActive = array_key_exists('active', $body)
        ? body_boolean($body['active'], 'active')
        : null;

    $pdo->beginTransaction();
    $stmt = $pdo->prepare(departure_select(true) . ' WHERE d.schedule_id = ? FOR UPDATE');
    $stmt->execute([$scheduleId]);
    $slot = $stmt->fetch();
    if (!$slot) {
        $pdo->rollBack();
        json_response(['message' => 'Departure not found.'], 404);
    }

    $season = $requestedSeason ?? ((bool)$slot['is_peak_season'] ? 'Peak' : 'Regular');
    $capacity = $requestedCapacity ?? (int)$slot['total_slots'];
    $active = $requestedActive ?? ($slot['status'] === 'open');
    if ($requestedActive !== null && $active !== ($slot['status'] === 'open')) {
        $pdo->rollBack();
        json_response(['message' => 'The current departure schema has no active-state field.', 'field' => 'active'], 422);
    }
    $booked = (int)$slot['total_slots'] - (int)$slot['slots_remaining'];
    if ($capacity < $booked) {
        $pdo->rollBack();
        json_response(['message' => 'Capacity cannot be lower than the seats already booked.', 'field' => 'capacity'], 409);
    }
    $surcharge = $season === 'Peak' ? (float)$slot['peak_surcharge_pct'] : 0;
    $stmt = $pdo->prepare('UPDATE departure_schedules SET slots_remaining = ?,
        is_peak_season = ?, surcharge_pct = ? WHERE schedule_id = ?');
    $stmt->execute([$capacity - $booked, $season === 'Peak' ? 1 : 0, $surcharge, $scheduleId]);
    $pdo->commit();
    $stmt = $pdo->prepare(departure_select(true) . ' WHERE d.schedule_id = ?');
    $stmt->execute([$scheduleId]);
    $slot = $stmt->fetch();
    return slot_view($slot, [
        'code' => $slot['code'],
        'name' => $slot['package_name'],
        'base_price' => $slot['base_price'],
        'is_active' => $slot['is_active'],
    ]);
}

function delete_departure(PDO $pdo, int $scheduleId): void
{
    $pdo->beginTransaction();
    $stmt = $pdo->prepare('SELECT schedule_id FROM departure_schedules WHERE schedule_id = ? FOR UPDATE');
    $stmt->execute([$scheduleId]);
    if (!$stmt->fetchColumn()) {
        $pdo->rollBack();
        json_response(['message' => 'Departure not found.'], 404);
    }
    $stmt = $pdo->prepare("SELECT COUNT(*) FROM bookings WHERE schedule_id = ? AND status <> 'cancelled'");
    $stmt->execute([$scheduleId]);
    if ((int)$stmt->fetchColumn() > 0) {
        $pdo->rollBack();
        json_response(['message' => 'This departure has active bookings and cannot be deleted.'], 409);
    }
    $stmt = $pdo->prepare("DELETE FROM bookings WHERE schedule_id = ? AND status = 'cancelled'");
    $stmt->execute([$scheduleId]);
    $stmt = $pdo->prepare('DELETE FROM departure_schedules WHERE schedule_id = ?');
    $stmt->execute([$scheduleId]);
    $pdo->commit();
}

function set_booking_payment_status(PDO $pdo, array $booking, string $status, int $directorId): void
{
    $pending = $pdo->prepare("UPDATE payments SET status = 'rejected', verified_by = ?, paid_at = NULL
        WHERE booking_id = ? AND status = 'pending'");
    $pending->execute([$directorId, $booking['booking_id']]);
    $stmt = $pdo->prepare("UPDATE payments SET status = 'rejected', verified_by = ?, paid_at = NULL
        WHERE booking_id = ? AND status = 'verified'");
    $stmt->execute([$directorId, $booking['booking_id']]);
    if ($status === 'unpaid') return;

    $total = (float)$booking['total_price'];
    $amount = $status === 'paid' ? $total : min(max(1, round($total * 0.2, 2)), max(0, $total - 0.01));
    $stmt = $pdo->prepare("INSERT INTO payments
        (booking_id, method, amount, verified_by, status, paid_at)
        VALUES (?, 'manual_proof', ?, ?, 'verified', NOW())");
    $stmt->execute([$booking['booking_id'], $amount, $directorId]);
}

function slot_view(array $slot, array $package): array
{
    $capacity = (int)$slot['total_slots']; $remaining = (int)$slot['slots_remaining'];
    $date = $slot['departure_date']; $past = $date < today_manila();
    return [
        'id' => (string)$slot['schedule_id'], 'scheduleId' => (int)$slot['schedule_id'], 'packageCode' => $package['code'],
        'packageName' => $package['name'] ?? $package['package_name'], 'nation' => $package['nation'] ?? '',
        'date' => $date, 'departure_date' => $date, 'returnDate' => $slot['return_date'],
        'season' => (bool)$slot['is_peak_season'] ? 'Peak' : 'Regular', 'capacity' => $capacity,
        'remaining' => $remaining, 'booked' => $capacity - $remaining, 'bookingsCount' => 0,
        'active' => $slot['status'] === 'open', 'packageActive' => (bool)($package['is_active'] ?? true), 'isPast' => $past,
        'activeSupported' => false,
        'fare' => round((float)($package['base_price'] ?? 0) * (1 + (float)$slot['surcharge_pct'] / 100), 2),
        'bookable' => $slot['status'] === 'open' && !empty($package['is_active'] ?? true) && !$past && $remaining > 0 && deadline_is_open($slot['booking_deadline']),
    ];
}
