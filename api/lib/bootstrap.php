<?php
declare(strict_types=1);

function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) return $pdo;
    $configFile = __DIR__ . '/../config.php';
    $config = is_file($configFile) ? require $configFile : [];
    $host = $config['host'] ?? getenv('SNE_DB_HOST') ?: '127.0.0.1';
    $name = $config['database'] ?? getenv('SNE_DB_NAME') ?: 'seven_nations_expedition';
    $user = $config['username'] ?? getenv('SNE_DB_USER') ?: 'root';
    $pass = $config['password'] ?? getenv('SNE_DB_PASS') ?: '';
    $pdo = new PDO("mysql:host={$host};dbname={$name};charset=utf8mb4", $user, $pass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    return $pdo;
}

function json_response(mixed $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function input(): array
{
    $decoded = json_decode(file_get_contents('php://input') ?: '{}', true);
    return is_array($decoded) ? $decoded : [];
}

function escape_html(?string $value): string
{
    return htmlspecialchars($value ?? '', ENT_QUOTES, 'UTF-8');
}

function require_role(?string $role = null): array
{
    $user = $_SESSION['user'] ?? null;
    if (!$user) json_response(['message' => 'Please log in to continue.'], 401);
    if ($role !== null && $user['role'] !== $role) json_response(['message' => 'You do not have access to this page.'], 403);
    return $user;
}

function require_director(): array
{
    $user = require_role();
    if (!in_array($user['role'], ['director', 'admin'], true)) {
        json_response(['message' => 'You do not have access to this page.'], 403);
    }
    return $user;
}

function clean_string(mixed $value, string $field, int $min, int $max): string
{
    $value = trim((string)$value);
    if (mb_strlen($value) < $min || mb_strlen($value) > $max) {
        json_response(['message' => "{$field} must be {$min} to {$max} characters.", 'field' => $field], 422);
    }
    return $value;
}

function public_user(array $user): array
{
    return ['role' => $user['role'], 'userId' => (int)$user['user_id'], 'name' => $user['full_name'], 'email' => $user['email']];
}

function today_manila(): string
{
    return (new DateTimeImmutable('now', new DateTimeZone('Asia/Manila')))->format('Y-m-d');
}

function deadline_is_open(string $deadline): bool
{
    $manila = new DateTimeZone('Asia/Manila');
    return new DateTimeImmutable($deadline, $manila) >= new DateTimeImmutable('now', $manila);
}

function route_path(): string
{
    $path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
    $base = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/api/index.php')), '/');
    if ($base !== '' && str_starts_with($path, $base)) $path = substr($path, strlen($base));
    return '/' . trim($path, '/');
}

function body_int(array $body, string $field, int $min, int $max): int
{
    $value = filter_var($body[$field] ?? null, FILTER_VALIDATE_INT);
    if ($value === false || $value < $min || $value > $max) {
        json_response(['message' => "Enter a whole number from {$min} to {$max}.", 'field' => $field], 422);
    }
    return $value;
}

function booking_view(PDO $pdo, array $row, bool $withPassengers = false): array
{
    $paidStmt = $pdo->prepare("SELECT COALESCE(SUM(amount), 0) FROM payments WHERE booking_id = ? AND status = 'verified'");
    $paidStmt->execute([$row['booking_id']]);
    $paid = (float)$paidStmt->fetchColumn();
    $refundStmt = $pdo->prepare("SELECT 1 FROM payments WHERE booking_id = ? AND status = 'refunded' LIMIT 1");
    $refundStmt->execute([$row['booking_id']]);
    $refunded = (bool)$refundStmt->fetchColumn();
    $addonsStmt = $pdo->prepare("SELECT description, quantity, unit_price FROM booking_line_items
        WHERE booking_id = ? AND item_type = 'addon' ORDER BY line_item_id");
    $addonsStmt->execute([$row['booking_id']]);
    $requestStmt = $pdo->prepare("SELECT method, amount FROM payments
        WHERE booking_id = ? AND status = 'pending' ORDER BY payment_id DESC LIMIT 1");
    $requestStmt->execute([$row['booking_id']]);
    $paymentRequest = $requestStmt->fetch();
    $methodNames = ['online' => 'Online payment', 'card' => 'Card', 'bank_transfer' => 'Bank transfer', 'cash' => 'Cash'];
    $departure = new DateTimeImmutable($row['departure_date'] . ' 00:00:00', new DateTimeZone('Asia/Manila'));
    $view = [
        'ref' => $row['invoice_ref'], 'invoice' => $row['invoice_ref'], 'userId' => (int)$row['user_id'],
        'customerName' => $row['customer_name'], 'customerEmail' => $row['customer_email'],
        'packageCode' => $row['package_code'], 'packageName' => $row['package_name'], 'nation' => $row['nation'],
        'duration' => $row['duration_days'] . 'D' . max(0, (int)$row['duration_days'] - 1) . 'N', 'slotId' => (string)$row['schedule_id'],
        'departureDate' => $row['departure_date'], 'season' => $row['is_peak_season'] ? 'Peak' : 'Regular',
        'adults' => (int)$row['num_adults'], 'children' => (int)$row['num_children'], 'infants' => (int)$row['num_infants'],
        'tier' => ['standard' => 'standard', 'premium' => 'comfort', 'luxury' => 'premium'][$row['package_tier']] ?? 'standard',
        'addons' => array_map(static fn($item) => [
            'label' => $item['description'],
            'price' => (float)$item['unit_price'],
        ], $addonsStmt->fetchAll()),
        'total' => (float)$row['total_price'], 'amountPaid' => $refunded ? 0 : $paid,
        'balance' => max(0, (float)$row['total_price'] - ($refunded ? 0 : $paid)), 'status' => $row['status'],
        'paymentStatus' => $refunded ? 'refunded' : ($paid >= (float)$row['total_price'] ? 'paid' : ($paid > 0 ? 'deposit' : 'unpaid')),
        'createdAt' => $row['created_at'],
        'paymentRequest' => $paymentRequest ? [
            'method' => $paymentRequest['method'],
            'methodName' => $methodNames[$paymentRequest['method']] ?? $paymentRequest['method'],
            'amount' => (float)$paymentRequest['amount'],
            'status' => 'pending',
        ] : null,
        'deadlines' => ['balanceDue' => $departure->modify('-30 days')->format(DateTimeInterface::ATOM), 'passengerLockAt' => $departure->modify('-7 days')->format(DateTimeInterface::ATOM)],
    ];
    if ($withPassengers) {
        $stmt = $pdo->prepare('SELECT passenger_id, full_name, passenger_type, birthdate, id_passport,
            dietary_req, emergency_contact, emergency_phone, verification_status, verification_note
            FROM passengers WHERE booking_id = ? ORDER BY passenger_id');
        $stmt->execute([$row['booking_id']]);
        $view['passengers'] = array_map(static fn($p) => [
            'id' => (string)$p['passenger_id'], 'name' => $p['full_name'], 'firstName' => strtok($p['full_name'], ' ') ?: '',
            'lastName' => trim(substr($p['full_name'], strlen(strtok($p['full_name'], ' ') ?: ''))),
            'type' => $p['passenger_type'], 'dob' => $p['birthdate'], 'idNumber' => $p['id_passport'],
            'diet' => $p['dietary_req'], 'emergencyName' => $p['emergency_contact'],
            'emergencyPhone' => $p['emergency_phone'] ?? '', 'verificationStatus' => $p['verification_status'],
            'verificationNote' => $p['verification_note'] ?? '',
        ], $stmt->fetchAll());
    }
    return $view;
}

function booking_select(): string
{
    return "SELECT b.*, c.user_id, c.full_name AS customer_name, c.email AS customer_email,
                   p.package_code, p.name AS package_name, p.duration_days, r.name AS nation,
                   d.departure_date, d.is_peak_season
            FROM bookings b JOIN clients c ON c.client_id = b.client_id
            JOIN departure_schedules d ON d.schedule_id = b.schedule_id
            JOIN tour_packages p ON p.package_id = d.package_id
            JOIN regions r ON r.region_id = p.region_id";
}

function get_booking(PDO $pdo, string $ref): ?array
{
    $stmt = $pdo->prepare(booking_select() . ' WHERE b.invoice_ref = ?');
    $stmt->execute([$ref]);
    return $stmt->fetch() ?: null;
}
