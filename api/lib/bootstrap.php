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
    if (!in_array($user['role'], ['director', 'admin', 'super_admin'], true)) {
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

function split_emergency_contact(?string $value): array
{
    $value = trim($value ?? '');
    if (str_contains($value, ' | ')) {
        return explode(' | ', $value, 2);
    }
    if (preg_match('/^(.*?)[,;]\s*(\+?[0-9][0-9 ()-]{6,})$/', $value, $matches)) {
        return [trim($matches[1]), trim($matches[2])];
    }
    return [$value, ''];
}

function booking_view(PDO $pdo, array $row, bool $withPassengers = false): array
{
    $paidStmt = $pdo->prepare("SELECT COALESCE(SUM(amount), 0) FROM payments WHERE booking_id = ? AND status = 'verified'");
    $paidStmt->execute([$row['booking_id']]);
    $paid = (float)$paidStmt->fetchColumn();
    $refundStmt = $pdo->prepare("SELECT 1 FROM payments WHERE booking_id = ? AND status = 'refunded' LIMIT 1");
    $refundStmt->execute([$row['booking_id']]);
    $refunded = (bool)$refundStmt->fetchColumn();
    $addonsStmt = $pdo->prepare("SELECT description, quantity, unit_price FROM booking_items
        WHERE booking_id = ? AND description LIKE 'Add-on: %' ORDER BY item_id");
    $addonsStmt->execute([$row['booking_id']]);
    $requestStmt = $pdo->prepare("SELECT method, amount FROM payments
        WHERE booking_id = ? AND status = 'pending' ORDER BY payment_id DESC LIMIT 1");
    $requestStmt->execute([$row['booking_id']]);
    $paymentRequest = $requestStmt->fetch();
    $methodNames = ['gcash' => 'GCash', 'maya' => 'Maya', 'card' => 'Card', 'manual_proof' => 'Manual payment'];
    $departure = new DateTimeImmutable($row['departure_date'] . ' 00:00:00', new DateTimeZone('Asia/Manila'));
    $view = [
        'ref' => $row['invoice_ref'], 'invoice' => $row['invoice_ref'], 'userId' => (int)$row['user_id'],
        'customerName' => $row['customer_name'], 'customerEmail' => $row['customer_email'],
        'packageCode' => $row['package_code'], 'packageName' => $row['package_name'], 'nation' => $row['nation'],
        'duration' => $row['duration_days'] . 'D' . max(0, (int)$row['duration_days'] - 1) . 'N', 'slotId' => (string)$row['schedule_id'],
        'departureDate' => $row['departure_date'], 'season' => $row['is_peak_season'] ? 'Peak' : 'Regular',
        'adults' => (int)$row['num_adults'], 'children' => (int)$row['num_children'], 'infants' => (int)$row['num_infants'],
        'tier' => $row['package_tier'],
        'addons' => array_map(static fn($item) => [
            'label' => preg_replace('/^Add-on:\s*/', '', $item['description']),
            'price' => (float)$item['unit_price'],
        ], $addonsStmt->fetchAll()),
        'total' => (float)$row['total_price'], 'amountPaid' => $refunded ? 0 : $paid,
        'balance' => max(0, (float)$row['total_price'] - ($refunded ? 0 : $paid)), 'status' => $row['display_status'],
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
        $stmt = $pdo->prepare('SELECT pax.passenger_id, pax.full_name, pax.passenger_type,
            pax.birthdate, pax.id_passport, pax.dietary_req, pax.emergency_contact,
            pax.emergency_phone, pax.verification_status, pax.verification_note,
            pax.reviewed_at, reviewer.username AS reviewer_name
            FROM passengers pax
            LEFT JOIN users reviewer ON reviewer.admin_id = pax.reviewed_by
            WHERE pax.booking_id = ? ORDER BY pax.passenger_id');
        $stmt->execute([$row['booking_id']]);
        $view['passengers'] = [];
        foreach ($stmt->fetchAll() as $p) {
            $contact = split_emergency_contact($p['emergency_contact']);
            $firstName = strtok($p['full_name'], ' ') ?: '';
            $view['passengers'][] = [
                'id' => (string)$p['passenger_id'], 'name' => $p['full_name'], 'firstName' => $firstName,
                'lastName' => trim(substr($p['full_name'], strlen($firstName))),
                'type' => $p['passenger_type'], 'dob' => $p['birthdate'], 'idNumber' => $p['id_passport'],
                'diet' => $p['dietary_req'], 'emergencyName' => $contact[0] ?? '',
                'emergencyPhone' => $p['emergency_phone'] ?: ($contact[1] ?? ''),
                'verificationStatus' => $p['verification_status'],
                'verificationNote' => $p['verification_note'] ?? '',
                'reviewedAt' => $p['reviewed_at'], 'reviewedBy' => $p['reviewer_name'],
                'dobSupported' => true, 'verificationSupported' => true,
            ];
        }
    }
    return $view;
}

function booking_select(): string
{
    return "SELECT b.*, c.client_id AS user_id, b.invoice_reference AS invoice_ref,
                   CASE WHEN b.status = 'pending_payment' THEN 'pending'
                        WHEN b.status = 'completed' THEN 'confirmed'
                        ELSE b.status END AS display_status,
                   c.full_name AS customer_name, c.email AS customer_email,
                   p.package_code, p.name AS package_name, p.duration_days, r.name AS nation,
                   d.departure_date, d.is_peak_season
            FROM bookings b JOIN clients c ON c.client_id = b.client_id
            JOIN departure_schedules d ON d.schedule_id = b.schedule_id
            JOIN tour_packages p ON p.package_id = d.package_id
            JOIN regions r ON r.region_id = p.region_id";
}

function departure_select(bool $withPackage = false): string
{
    $packageColumns = $withPackage
        ? ", p.package_code AS code, p.name AS package_name, p.base_price,
               ROUND((p.peak_price - p.base_price) * 100 / NULLIF(p.base_price, 0), 2) AS peak_surcharge_pct,
               p.is_active"
        : '';
    $packageJoin = $withPackage ? ' JOIN tour_packages p ON p.package_id = d.package_id' : '';
    return "SELECT d.schedule_id, d.package_id, d.departure_date, d.return_date,
                   d.slots_remaining, d.is_peak_season, d.surcharge_pct,
                   d.slots_remaining + COALESCE((
                       SELECT SUM(b.num_adults + b.num_children)
                       FROM bookings b
                       WHERE b.schedule_id = d.schedule_id AND b.status <> 'cancelled'
                   ), 0) AS total_slots,
                   DATE_SUB(CONCAT(d.departure_date, ' 00:00:00'), INTERVAL 30 DAY) AS booking_deadline,
                   CASE WHEN d.departure_date >= CURDATE() AND d.slots_remaining > 0
                        THEN 'open' ELSE 'closed' END AS status{$packageColumns}
            FROM departure_schedules d{$packageJoin}";
}

function get_booking(PDO $pdo, string $ref): ?array
{
    $stmt = $pdo->prepare(booking_select() . ' WHERE b.invoice_reference = ?');
    $stmt->execute([$ref]);
    return $stmt->fetch() ?: null;
}
