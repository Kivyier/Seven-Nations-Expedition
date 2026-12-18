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
        $stmt = $pdo->prepare('SELECT user_id FROM users WHERE email = ?');
        $stmt->execute([$email]);
        if ($stmt->fetch()) json_response(['message' => 'An account with this email already exists.', 'field' => 'email'], 409);
        $pdo->beginTransaction();
        $stmt = $pdo->prepare("INSERT INTO users (username, password_hash, email, role, is_active) VALUES (?, ?, ?, 'customer', 1)");
        $stmt->execute([$email, password_hash($password, PASSWORD_DEFAULT), $email]);
        $userId = (int)$pdo->lastInsertId();
        $stmt = $pdo->prepare('INSERT INTO clients (user_id, full_name, email, phone) VALUES (?, ?, ?, ?)');
        $stmt->execute([$userId, $name, $email, preg_replace('/[\\s-]/', '', $phone)]);
        $pdo->commit();
        session_regenerate_id(true);
        $_SESSION['user'] = ['user_id' => $userId, 'full_name' => $name, 'email' => $email, 'role' => 'customer'];
        json_response(public_user($_SESSION['user']), 201);
    }
    if ($method === 'POST' && $path === '/auth/login') {
        $email = strtolower(trim((string)($body['email'] ?? '')));
        $password = (string)($body['password'] ?? '');
        $role = ($body['role'] ?? '') === 'director' ? 'director' : 'customer';
        $stmt = $pdo->prepare("SELECT u.user_id, u.password_hash, u.role, c.full_name, u.email FROM users u LEFT JOIN clients c ON c.user_id = u.user_id WHERE u.email = ? AND u.is_active = 1 LIMIT 1");
        $stmt->execute([$email]);
        $account = $stmt->fetch();
        $allowed = $account && password_verify($password, $account['password_hash']) && (($role === 'director' && in_array($account['role'], ['director', 'admin'], true)) || ($role === 'customer' && $account['role'] === 'customer'));
        if (!$allowed) json_response(['message' => 'No account matches those details for this portal.'], 401);
        $name = $account['full_name'] ?: $account['email'];
        $touch = $pdo->prepare('UPDATE users SET last_login_at = NOW() WHERE user_id = ?');
        $touch->execute([$account['user_id']]);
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
        $stmt = $pdo->query("SELECT p.package_id, p.package_code AS code, p.name, p.duration_days, p.base_price, p.max_slots, p.description, p.is_active, r.name AS nation, LOWER(REPLACE(r.name, ' ', '-')) AS slug, (SELECT COALESCE(MAX(d.surcharge_pct),0) FROM departure_schedules d WHERE d.package_id=p.package_id AND d.is_peak_season=1) AS peak_surcharge FROM tour_packages p JOIN regions r ON r.region_id = p.region_id WHERE p.is_active = 1 ORDER BY p.package_id");
        $packages = [];
        foreach ($stmt->fetchAll() as $row) {
            $row['dur'] = (int)$row['duration_days'] . 'D' . max(0, (int)$row['duration_days'] - 1) . 'N';
            $row['base'] = (float)$row['base_price']; $row['peak'] = round((float)$row['base_price'] * (1 + (float)$row['peak_surcharge'] / 100), 2);
            $row['active'] = (bool)$row['is_active'];
            $slotStmt = $pdo->prepare('SELECT schedule_id, departure_date, return_date, total_slots, slots_remaining, booking_deadline, status, is_peak_season, surcharge_pct FROM departure_schedules WHERE package_id = ? ORDER BY departure_date');
            $slotStmt->execute([$row['package_id']]);
            $row['departures'] = array_map(static fn($s) => slot_view($s, $row), $slotStmt->fetchAll());
            $packages[] = $row;
        }
        json_response($packages);
    }
    if ($method === 'GET' && $path === '/slots') {
        $sql = 'SELECT d.*, p.package_code AS code, p.name AS package_name, p.base_price, p.is_active FROM departure_schedules d JOIN tour_packages p ON p.package_id = d.package_id WHERE 1=1';
        $params = [];
        if (!empty($query['packageCode'])) { $sql .= ' AND p.package_code = ?'; $params[] = $query['packageCode']; }
        if (($query['upcoming'] ?? '') === '1') { $sql .= ' AND d.departure_date >= ?'; $params[] = today_manila(); }
        $sql .= ' ORDER BY p.package_code, d.departure_date';
        $stmt = $pdo->prepare($sql); $stmt->execute($params);
        json_response(array_map(static fn($s) => slot_view($s, ['code' => $s['code'], 'name' => $s['package_name'], 'base_price' => $s['base_price'], 'is_active' => $s['is_active']]), $stmt->fetchAll()));
    }
    if ($method === 'GET' && ($path === '/bookings' || preg_match('#^/bookings/([^/]+)$#', $path, $match))) {
        $session = require_role();
        $ref = $match[1] ?? null;
        if ($ref !== null) {
            $booking = get_booking($pdo, rawurldecode($ref));
            if (!$booking || ($session['role'] === 'customer' && (int)$booking['user_id'] !== (int)$session['user_id'])) json_response(['message' => 'Booking not found.'], 404);
            json_response(booking_view($pdo, $booking, true));
        }
        $sql = booking_select(); $where = []; $params = [];
        if ($session['role'] === 'customer') { $where[] = 'c.user_id = ?'; $params[] = $session['user_id']; }
        if ($session['role'] !== 'customer' && !empty($query['status'])) { $where[] = 'b.status = ?'; $params[] = $query['status']; }
        if ($session['role'] !== 'customer' && !empty($query['nation'])) { $where[] = 'r.name = ?'; $params[] = $query['nation']; }
        if ($session['role'] !== 'customer' && !empty($query['q'])) { $where[] = '(b.invoice_ref LIKE ? OR c.full_name LIKE ? OR c.email LIKE ?)'; $like = '%' . $query['q'] . '%'; array_push($params, $like, $like, $like); }
        if ($where) $sql .= ' WHERE ' . implode(' AND ', $where);
        $sql .= ' ORDER BY b.created_at DESC';
        $stmt = $pdo->prepare($sql); $stmt->execute($params);
        json_response(array_map(static fn($b) => booking_view($pdo, $b), $stmt->fetchAll()));
    }
    if ($method === 'POST' && $path === '/bookings') {
        $session = require_role('customer'); $adults = body_int($body, 'adults', 1, 20);
        $children = body_int($body, 'children', 0, 20); $infants = body_int($body, 'infants', 0, 20);
        if ($adults + $children + $infants > 20) json_response(['message' => 'A booking can have up to 20 travelers.', 'field' => 'adults'], 422);
        $pdo->beginTransaction();
        $stmt = $pdo->prepare("SELECT d.*, p.package_code, p.base_price, p.package_id FROM departure_schedules d JOIN tour_packages p ON p.package_id = d.package_id WHERE p.package_code = ? AND d.schedule_id = ? AND p.is_active = 1 FOR UPDATE");
        $stmt->execute([(string)($body['packageCode'] ?? ''), (int)($body['slotId'] ?? 0)]);
        $slot = $stmt->fetch();
        if (!$slot || $slot['status'] !== 'open' || $slot['departure_date'] < today_manila() || strtotime($slot['booking_deadline']) < time()) { $pdo->rollBack(); json_response(['message' => 'This departure is closed for booking.', 'field' => 'slotId'], 422); }
        $seats = $adults + $children;
        if ($seats > (int)$slot['slots_remaining']) { $pdo->rollBack(); json_response(['message' => 'There are not enough seats left on this departure.', 'field' => 'adults'], 409); }
        $fare = (float)$slot['base_price'] * (1 + (float)$slot['surcharge_pct'] / 100);
        $addons = ['airport' => ['Airport transfers', 600], 'extra-night' => ['Extra night stay', 1900], 'single-occupancy' => ['Single-occupancy supplement', 1500]];
        $requested = is_array($body['addons'] ?? null) ? array_values(array_unique($body['addons'])) : [];
        foreach ($requested as $code) if (!isset($addons[$code])) { $pdo->rollBack(); json_response(['message' => 'An add-on is not available.', 'field' => 'addons'], 422); }
        $addonTotal = array_sum(array_map(static fn($code) => $addons[$code][1], $requested));
        $total = $fare * $adults + round($fare * .75) * $children + $addonTotal;
        $clientStmt = $pdo->prepare('SELECT client_id FROM clients WHERE user_id = ?'); $clientStmt->execute([$session['user_id']]); $clientId = (int)$clientStmt->fetchColumn();
        $reference = 'SNE-' . date('ymd') . '-' . strtoupper(bin2hex(random_bytes(4)));
        $deadline = (new DateTimeImmutable($slot['departure_date'], new DateTimeZone('Asia/Manila')))->modify('-30 days')->format('Y-m-d H:i:s');
        $stmt = $pdo->prepare("INSERT INTO bookings (client_id, schedule_id, invoice_ref, num_adults, num_children, num_infants, total_price, status, payment_deadline, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, NOW())");
        $stmt->execute([$clientId, $slot['schedule_id'], $reference, $adults, $children, $infants, $total, $deadline]);
        $bookingId = (int)$pdo->lastInsertId();
        $line = $pdo->prepare('INSERT INTO booking_line_items (booking_id, item_type, description, quantity, unit_price, subtotal) VALUES (?, ?, ?, ?, ?, ?)');
        $line->execute([$bookingId, 'package', $slot['package_code'] . ' departure ' . $slot['departure_date'], $adults, $fare, $adults * $fare]);
        if ($children > 0) $line->execute([$bookingId, 'package', $slot['package_code'] . ' child fare', $children, round($fare * .75, 2), $children * round($fare * .75, 2)]);
        foreach ($requested as $code) $line->execute([$bookingId, 'addon', $addons[$code][0], 1, $addons[$code][1], $addons[$code][1]]);
        $passengers = is_array($body['passengers'] ?? null) ? $body['passengers'] : [];
        $types = array_merge(array_fill(0, $adults, 'adult'), array_fill(0, $children, 'child'), array_fill(0, $infants, 'infant'));
        $passengerInsert = $pdo->prepare('INSERT INTO passengers (booking_id, full_name, passenger_type) VALUES (?, ?, ?)');
        foreach ($types as $i => $type) {
            $person = $passengers[$i] ?? []; $fullName = trim((string)($person['name'] ?? trim(($person['firstName'] ?? '') . ' ' . ($person['lastName'] ?? ''))));
            if ($fullName !== '' && mb_strlen($fullName) > 100) { $pdo->rollBack(); json_response(['message' => 'Passenger name is too long.', 'field' => 'passengers'], 422); }
            $passengerInsert->execute([$bookingId, $fullName, $type]);
        }
        $update = $pdo->prepare('UPDATE departure_schedules SET slots_remaining = slots_remaining - ? WHERE schedule_id = ? AND slots_remaining >= ?');
        $update->execute([$seats, $slot['schedule_id'], $seats]);
        if ($update->rowCount() !== 1) { $pdo->rollBack(); json_response(['message' => 'There are not enough seats left on this departure.'], 409); }
        $pdo->commit();
        json_response(booking_view($pdo, get_booking($pdo, $reference), true), 201);
    }
    if ($method === 'PATCH' && preg_match('#^/passengers/([^/]+)$#', $path, $match)) {
        $session = require_role(); $id = filter_var(rawurldecode($match[1]), FILTER_VALIDATE_INT);
        $stmt = $pdo->prepare(booking_select() . ' JOIN passengers pax ON pax.booking_id = b.booking_id WHERE pax.passenger_id = ?');
        $stmt->execute([$id]); $booking = $stmt->fetch();
        if (!$booking || ($session['role'] === 'customer' && (int)$booking['user_id'] !== (int)$session['user_id'])) json_response(['message' => 'Passenger record not found.'], 404);
        if ($session['role'] === 'customer' && (new DateTimeImmutable('now', new DateTimeZone('Asia/Manila'))) >= (new DateTimeImmutable($booking['departure_date'], new DateTimeZone('Asia/Manila')))->modify('-7 days')) json_response(['message' => 'Passenger details are locked within 7 days of departure.'], 409);
        $fullName = clean_string($body['name'] ?? trim((string)($body['firstName'] ?? '') . ' ' . (string)($body['lastName'] ?? '')), 'name', 2, 100);
        $dob = trim((string)($body['dob'] ?? '')); $passport = trim((string)($body['idNumber'] ?? ''));
        if ($dob !== '' && (!preg_match('/^\\d{4}-\\d{2}-\\d{2}$/', $dob) || $dob > today_manila())) json_response(['message' => 'Enter a valid date of birth.', 'field' => 'dob'], 422);
        if ($passport !== '' && !preg_match('/^[A-Za-z0-9-]{4,30}$/', $passport)) json_response(['message' => 'ID or passport number should be 4 to 30 letters or digits.', 'field' => 'idNumber'], 422);
        $stmt = $pdo->prepare('UPDATE passengers SET full_name = ?, birthdate = NULLIF(?, \'\'), id_passport = NULLIF(?, \'\'), dietary_req = ?, emergency_contact = ? WHERE passenger_id = ?');
        $stmt->execute([$fullName, $dob, $passport, mb_substr(trim((string)($body['diet'] ?? '')), 0, 255), trim((string)($body['emergencyName'] ?? '')), $id]);
        $stmt = $pdo->prepare('SELECT passenger_id, full_name, passenger_type, birthdate, id_passport, dietary_req, emergency_contact FROM passengers WHERE passenger_id = ?');
        $stmt->execute([$id]); $p = $stmt->fetch();
        json_response(['id' => (string)$p['passenger_id'], 'name' => $p['full_name'], 'type' => $p['passenger_type'], 'dob' => $p['birthdate'], 'idNumber' => $p['id_passport'], 'diet' => $p['dietary_req'], 'emergencyName' => $p['emergency_contact']]);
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
        'active' => $slot['status'] === 'open', 'isPast' => $past,
        'fare' => round((float)($package['base_price'] ?? 0) * (1 + (float)$slot['surcharge_pct'] / 100), 2),
        'bookable' => $slot['status'] === 'open' && !empty($package['is_active'] ?? true) && !$past && $remaining > 0 && strtotime($slot['booking_deadline']) >= time(),
    ];
}
