-- Seven Nations Expedition: MySQL 8 / MariaDB schema for the Tranche 4 ERD.
CREATE DATABASE IF NOT EXISTS seven_nations_expedition CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE seven_nations_expedition;

CREATE TABLE IF NOT EXISTS regions (
  region_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(50) NOT NULL UNIQUE,
  element VARCHAR(30) NOT NULL,
  description TEXT NULL,
  hero_image VARCHAR(255) NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS users (
  user_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  email VARCHAR(100) NOT NULL UNIQUE,
  role ENUM('customer','director','admin') NOT NULL DEFAULT 'customer',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS clients (
  client_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL UNIQUE,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(100) NOT NULL UNIQUE,
  phone VARCHAR(20) NULL,
  id_passport VARCHAR(50) NULL,
  dietary_req VARCHAR(255) NULL,
  emergency_contact VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_clients_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS inquiries (
  inquiry_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  client_id INT UNSIGNED NULL,
  region_id INT UNSIGNED NOT NULL,
  message TEXT NOT NULL,
  status ENUM('new','contacted','closed') NOT NULL DEFAULT 'new',
  submitted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_inquiries_client FOREIGN KEY (client_id) REFERENCES clients(client_id) ON DELETE SET NULL,
  CONSTRAINT fk_inquiries_region FOREIGN KEY (region_id) REFERENCES regions(region_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS tour_packages (
  package_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  region_id INT UNSIGNED NOT NULL,
  package_code VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  duration_days INT UNSIGNED NOT NULL,
  base_price DECIMAL(10,2) NOT NULL,
  peak_surcharge_pct DECIMAL(5,2) NOT NULL DEFAULT 25.00,
  theme VARCHAR(50) NULL,
  max_slots INT UNSIGNED NOT NULL DEFAULT 20,
  description TEXT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT fk_packages_region FOREIGN KEY (region_id) REFERENCES regions(region_id),
  CONSTRAINT chk_package_price CHECK (base_price >= 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS departure_schedules (
  schedule_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  package_id INT UNSIGNED NOT NULL,
  departure_date DATE NOT NULL,
  return_date DATE NOT NULL,
  total_slots INT UNSIGNED NOT NULL,
  slots_remaining INT UNSIGNED NOT NULL,
  booking_deadline DATETIME NOT NULL,
  status ENUM('open','closed','cancelled') NOT NULL DEFAULT 'open',
  is_peak_season BOOLEAN NOT NULL DEFAULT FALSE,
  surcharge_pct DECIMAL(5,2) NOT NULL DEFAULT 0,
  CONSTRAINT fk_schedule_package FOREIGN KEY (package_id) REFERENCES tour_packages(package_id) ON DELETE CASCADE,
  CONSTRAINT uq_package_departure UNIQUE (package_id, departure_date),
  CONSTRAINT chk_schedule_slots CHECK (slots_remaining <= total_slots)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS bookings (
  booking_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  client_id INT UNSIGNED NOT NULL,
  schedule_id INT UNSIGNED NOT NULL,
  processed_by INT UNSIGNED NULL,
  invoice_ref VARCHAR(30) NOT NULL UNIQUE,
  package_tier ENUM('standard','premium','luxury') NOT NULL DEFAULT 'standard',
  num_adults INT UNSIGNED NOT NULL,
  num_children INT UNSIGNED NOT NULL DEFAULT 0,
  num_infants INT UNSIGNED NOT NULL DEFAULT 0,
  total_price DECIMAL(12,2) NOT NULL,
  status ENUM('pending','confirmed','cancelled') NOT NULL DEFAULT 'pending',
  payment_deadline DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_bookings_client FOREIGN KEY (client_id) REFERENCES clients(client_id),
  CONSTRAINT fk_bookings_schedule FOREIGN KEY (schedule_id) REFERENCES departure_schedules(schedule_id),
  CONSTRAINT fk_bookings_processor FOREIGN KEY (processed_by) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS booking_line_items (
  line_item_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  booking_id INT UNSIGNED NOT NULL,
  item_type ENUM('package','addon','fee') NOT NULL,
  description VARCHAR(255) NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  unit_price DECIMAL(10,2) NOT NULL,
  subtotal DECIMAL(12,2) NOT NULL,
  CONSTRAINT fk_line_booking FOREIGN KEY (booking_id) REFERENCES bookings(booking_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS passengers (
  passenger_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  booking_id INT UNSIGNED NOT NULL,
  full_name VARCHAR(100) NOT NULL DEFAULT '',
  passenger_type ENUM('adult','child','infant') NOT NULL,
  birthdate DATE NULL,
  id_passport VARCHAR(50) NULL,
  dietary_req VARCHAR(255) NULL,
  emergency_contact VARCHAR(255) NULL,
  emergency_phone VARCHAR(30) NULL,
  verification_status ENUM('pending','verified','needs_review') NOT NULL DEFAULT 'pending',
  verification_note VARCHAR(500) NULL,
  reviewed_at DATETIME NULL,
  reviewed_by INT UNSIGNED NULL,
  CONSTRAINT fk_passenger_booking FOREIGN KEY (booking_id) REFERENCES bookings(booking_id) ON DELETE CASCADE,
  CONSTRAINT fk_passenger_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS payments (
  payment_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  booking_id INT UNSIGNED NOT NULL,
  method ENUM('cash','bank_transfer','card','online') NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  proof_file VARCHAR(255) NULL,
  verified_by INT UNSIGNED NULL,
  status ENUM('pending','verified','rejected','refunded') NOT NULL DEFAULT 'pending',
  paid_at DATETIME NULL,
  CONSTRAINT fk_payment_booking FOREIGN KEY (booking_id) REFERENCES bookings(booking_id) ON DELETE CASCADE,
  CONSTRAINT fk_payment_verifier FOREIGN KEY (verified_by) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

INSERT IGNORE INTO regions (name, element, description, hero_image) VALUES
('Mondstadt','Anemo','The City of Freedom','mond-1.jpg'),
('Liyue','Geo','The Harbor of Stone and Commerce','liyue-1.jpg'),
('Inazuma','Electro','The Realm of Eternal Thunder','inazuma-1.jpg'),
('Sumeru','Dendro','The City of Wisdom and rainforest','sumeru-1.jpg'),
('Fontaine','Hydro','The Capital of Justice','fontaine-1.jpg'),
('Natlan','Pyro','The Land of Ash and Valor','natlan-1.jpg'),
('Snezhnaya','Cryo','The Eternal White Tundra','snezhnaya-1.jpg');

INSERT IGNORE INTO tour_packages
  (region_id, package_code, name, duration_days, base_price, peak_surcharge_pct, theme, max_slots, is_active)
SELECT r.region_id, seed.package_code, seed.name, seed.duration_days, seed.base_price,
       25.00, r.element, 20, TRUE
FROM (
  SELECT 'Mondstadt' AS region_name, 'MOND-01' AS package_code, 'The City of Freedom Expedition' AS name, 3 AS duration_days, 12500.00 AS base_price
  UNION ALL SELECT 'Liyue', 'LIYU-02', 'The Harbor of Stone and Commerce', 4, 15000.00
  UNION ALL SELECT 'Inazuma', 'INAZ-03', 'The Realm of Eternal Thunder', 4, 18000.00
  UNION ALL SELECT 'Sumeru', 'SUME-04', 'The City of Wisdom & Rainforest Retreat', 3, 14000.00
  UNION ALL SELECT 'Fontaine', 'FONT-05', 'The Capital of Justice, Steam, and Aquanics', 5, 20000.00
  UNION ALL SELECT 'Natlan', 'NATL-06', 'The Land of Ash, Hot Springs, and Valor', 4, 16500.00
  UNION ALL SELECT 'Snezhnaya', 'SNEZ-07', 'The Eternal White Tundra', 5, 22000.00
) AS seed
JOIN regions r ON r.name = seed.region_name;

-- Demo customers use Travel2026; the Director uses Director2026.
INSERT IGNORE INTO users (username, password_hash, email, role) VALUES
('traveler@example.com','$2y$10$jwVHD8WLm6.xRxSDGpB4L.CMwdxHAwQPvmjSSLQOTWWPbhZK5peMe','traveler@example.com','customer'),
('director@sevennations.test','$2y$10$j76EjJjn/O0tGHeZrkza1u63V3.EjKHYIywdWEZF68c8i6U/9Gpiq','director@sevennations.test','director'),
('maria.santos@example.com','$2y$10$jwVHD8WLm6.xRxSDGpB4L.CMwdxHAwQPvmjSSLQOTWWPbhZK5peMe','maria.santos@example.com','customer'),
('juan.delacruz@example.com','$2y$10$jwVHD8WLm6.xRxSDGpB4L.CMwdxHAwQPvmjSSLQOTWWPbhZK5peMe','juan.delacruz@example.com','customer'),
('aiko.tanaka@example.com','$2y$10$jwVHD8WLm6.xRxSDGpB4L.CMwdxHAwQPvmjSSLQOTWWPbhZK5peMe','aiko.tanaka@example.com','customer');

INSERT IGNORE INTO clients (user_id, full_name, email, phone)
SELECT user_id, 'Demo Traveler', email, '+639171234567' FROM users WHERE email = 'traveler@example.com' AND role = 'customer';
INSERT IGNORE INTO clients (user_id, full_name, email, phone)
SELECT user_id, 'Maria Santos', email, '+639181112233' FROM users WHERE email = 'maria.santos@example.com' AND role = 'customer';
INSERT IGNORE INTO clients (user_id, full_name, email, phone)
SELECT user_id, 'Juan Dela Cruz', email, '+639195556677' FROM users WHERE email = 'juan.delacruz@example.com' AND role = 'customer';
INSERT IGNORE INTO clients (user_id, full_name, email, phone)
SELECT user_id, 'Aiko Tanaka', email, '+639204448899' FROM users WHERE email = 'aiko.tanaka@example.com' AND role = 'customer';

INSERT IGNORE INTO departure_schedules
  (package_id, departure_date, return_date, total_slots, slots_remaining, booking_deadline, status, is_peak_season, surcharge_pct)
SELECT p.package_id, seed.departure_date,
       DATE_ADD(seed.departure_date, INTERVAL p.duration_days - 1 DAY),
       seed.total_slots, seed.total_slots,
       CONCAT(DATE_SUB(seed.departure_date, INTERVAL 30 DAY), ' 23:59:59'),
       'open', seed.is_peak_season,
       IF(seed.is_peak_season, p.peak_surcharge_pct, 0)
FROM (
  SELECT 'MOND-01' AS package_code, '2027-01-09' AS departure_date, 12 AS total_slots, FALSE AS is_peak_season
  UNION ALL SELECT 'MOND-01', '2027-03-13', 12, FALSE
  UNION ALL SELECT 'LIYU-02', '2027-02-06', 8, FALSE
  UNION ALL SELECT 'LIYU-02', '2027-04-10', 12, FALSE
  UNION ALL SELECT 'INAZ-03', '2027-01-09', 12, TRUE
  UNION ALL SELECT 'INAZ-03', '2027-05-15', 10, TRUE
  UNION ALL SELECT 'SUME-04', '2027-03-06', 5, FALSE
  UNION ALL SELECT 'SUME-04', '2027-05-22', 10, TRUE
  UNION ALL SELECT 'FONT-05', '2027-02-20', 12, TRUE
  UNION ALL SELECT 'FONT-05', '2027-06-05', 12, FALSE
  UNION ALL SELECT 'NATL-06', '2027-03-20', 12, FALSE
  UNION ALL SELECT 'NATL-06', '2027-06-19', 12, TRUE
  UNION ALL SELECT 'SNEZ-07', '2027-04-10', 8, FALSE
  UNION ALL SELECT 'SNEZ-07', '2027-07-03', 10, FALSE
) AS seed
JOIN tour_packages p ON p.package_code = seed.package_code;

INSERT IGNORE INTO bookings
  (client_id, schedule_id, processed_by, invoice_ref, package_tier, num_adults, num_children,
   num_infants, total_price, status, payment_deadline, created_at)
SELECT c.client_id, d.schedule_id,
       CASE WHEN sample.status = 'pending' THEN NULL ELSE director.user_id END,
       sample.invoice_ref, sample.package_tier, sample.num_adults, sample.num_children,
       sample.num_infants, sample.total_price, sample.status,
       DATE_SUB(CONCAT(d.departure_date, ' 00:00:00'), INTERVAL 30 DAY), sample.created_at
FROM (
  SELECT 'SNE-DEMO-0001' AS invoice_ref, 'traveler@example.com' AS email, 'NATL-06' AS package_code, '2027-03-20' AS departure_date, 'standard' AS package_tier, 1 AS num_adults, 0 AS num_children, 0 AS num_infants, 16500.00 AS total_price, 'pending' AS status, '2026-12-01 09:00:00' AS created_at
  UNION ALL SELECT 'SNE-DEMO-0002', 'maria.santos@example.com', 'LIYU-02', '2027-02-06', 'premium', 2, 1, 0, 46800.00, 'confirmed', '2026-12-03 14:20:00'
  UNION ALL SELECT 'SNE-DEMO-0003', 'juan.delacruz@example.com', 'SNEZ-07', '2027-04-10', 'standard', 1, 1, 0, 39100.00, 'pending', '2026-12-05 11:30:00'
  UNION ALL SELECT 'SNE-DEMO-0004', 'aiko.tanaka@example.com', 'FONT-05', '2027-02-20', 'luxury', 2, 0, 0, 58500.00, 'confirmed', '2026-11-28 08:15:00'
  UNION ALL SELECT 'SNE-DEMO-0005', 'maria.santos@example.com', 'MOND-01', '2027-01-09', 'standard', 1, 0, 0, 12500.00, 'cancelled', '2026-11-15 11:30:00'
  UNION ALL SELECT 'SNE-DEMO-0006', 'traveler@example.com', 'SUME-04', '2027-03-06', 'standard', 2, 1, 0, 40400.00, 'confirmed', '2026-12-08 16:45:00'
  UNION ALL SELECT 'SNE-DEMO-0007', 'juan.delacruz@example.com', 'NATL-06', '2027-06-19', 'standard', 1, 0, 0, 20625.00, 'pending', '2026-12-09 10:20:00'
) AS sample
JOIN clients c ON c.email = sample.email
JOIN tour_packages p ON p.package_code = sample.package_code
JOIN departure_schedules d ON d.package_id = p.package_id AND d.departure_date = sample.departure_date
JOIN users director ON director.email = 'director@sevennations.test' AND director.role = 'director';

INSERT INTO booking_line_items (booking_id, item_type, description, quantity, unit_price, subtotal)
SELECT b.booking_id, sample.item_type, sample.description, sample.quantity, sample.unit_price, sample.subtotal
FROM (
  SELECT 'SNE-DEMO-0001' AS invoice_ref, 'package' AS item_type, 'NATL-06 departure 2027-03-20' AS description, 1 AS quantity, 16500.00 AS unit_price, 16500.00 AS subtotal
  UNION ALL SELECT 'SNE-DEMO-0002', 'package', 'LIYU-02 Comfort adult fare', 2, 16800.00, 33600.00
  UNION ALL SELECT 'SNE-DEMO-0002', 'package', 'LIYU-02 child fare', 1, 12600.00, 12600.00
  UNION ALL SELECT 'SNE-DEMO-0002', 'addon', 'Airport transfers', 1, 600.00, 600.00
  UNION ALL SELECT 'SNE-DEMO-0003', 'package', 'SNEZ-07 Standard adult fare', 1, 22000.00, 22000.00
  UNION ALL SELECT 'SNE-DEMO-0003', 'package', 'SNEZ-07 child fare', 1, 16500.00, 16500.00
  UNION ALL SELECT 'SNE-DEMO-0003', 'addon', 'Airport transfers', 1, 600.00, 600.00
  UNION ALL SELECT 'SNE-DEMO-0004', 'package', 'FONT-05 Premium peak adult fare', 2, 28500.00, 57000.00
  UNION ALL SELECT 'SNE-DEMO-0004', 'addon', 'Single-occupancy supplement', 1, 1500.00, 1500.00
  UNION ALL SELECT 'SNE-DEMO-0005', 'package', 'MOND-01 departure 2027-01-09', 1, 12500.00, 12500.00
  UNION ALL SELECT 'SNE-DEMO-0006', 'package', 'SUME-04 Standard adult fare', 2, 14000.00, 28000.00
  UNION ALL SELECT 'SNE-DEMO-0006', 'package', 'SUME-04 child fare', 1, 10500.00, 10500.00
  UNION ALL SELECT 'SNE-DEMO-0006', 'addon', 'Extra night stay', 1, 1900.00, 1900.00
  UNION ALL SELECT 'SNE-DEMO-0007', 'package', 'NATL-06 Peak adult fare', 1, 20625.00, 20625.00
) AS sample
JOIN bookings b ON b.invoice_ref = sample.invoice_ref
WHERE NOT EXISTS (
  SELECT 1 FROM booking_line_items existing
  WHERE existing.booking_id = b.booking_id AND existing.description = sample.description
);

INSERT INTO payments (booking_id, method, amount, verified_by, status, paid_at)
SELECT b.booking_id, sample.method, sample.amount,
       CASE WHEN sample.status IN ('verified', 'refunded') THEN director.user_id ELSE NULL END,
       sample.status, sample.paid_at
FROM (
  SELECT 'SNE-DEMO-0001' AS invoice_ref, 'online' AS method, 5000.00 AS amount, 'pending' AS status, NULL AS paid_at
  UNION ALL SELECT 'SNE-DEMO-0002', 'online', 5000.00, 'verified', '2026-12-10 10:00:00'
  UNION ALL SELECT 'SNE-DEMO-0003', 'bank_transfer', 5000.00, 'pending', NULL
  UNION ALL SELECT 'SNE-DEMO-0004', 'card', 58500.00, 'verified', '2026-12-05 09:20:00'
  UNION ALL SELECT 'SNE-DEMO-0005', 'cash', 12500.00, 'refunded', '2026-11-18 11:30:00'
  UNION ALL SELECT 'SNE-DEMO-0006', 'online', 5000.00, 'verified', '2026-12-12 13:00:00'
  UNION ALL SELECT 'SNE-DEMO-0007', 'online', 5000.00, 'pending', NULL
) AS sample
JOIN bookings b ON b.invoice_ref = sample.invoice_ref
JOIN users director ON director.email = 'director@sevennations.test' AND director.role = 'director'
WHERE NOT EXISTS (
  SELECT 1 FROM payments existing
  WHERE existing.booking_id = b.booking_id AND existing.method = sample.method
    AND existing.amount = sample.amount AND existing.status = sample.status
);

INSERT INTO passengers
  (booking_id, full_name, passenger_type, birthdate, id_passport, dietary_req,
   emergency_contact, emergency_phone, verification_status, verification_note, reviewed_at, reviewed_by)
SELECT b.booking_id, sample.full_name, sample.passenger_type, sample.birthdate, sample.id_passport,
       sample.dietary_req, sample.emergency_contact, sample.emergency_phone,
       sample.verification_status, sample.verification_note, sample.reviewed_at,
       CASE WHEN sample.reviewed_at IS NULL THEN NULL ELSE director.user_id END
FROM (
  SELECT 'SNE-DEMO-0001' AS invoice_ref, 'Demo Traveler' AS full_name, 'adult' AS passenger_type, '1992-03-14' AS birthdate, 'DEMO-A0001' AS id_passport, NULL AS dietary_req, 'Alex Traveler' AS emergency_contact, '+639171000001' AS emergency_phone, 'pending' AS verification_status, NULL AS verification_note, NULL AS reviewed_at
  UNION ALL SELECT 'SNE-DEMO-0002', 'Maria Santos', 'adult', '1987-06-23', 'DEMO-A0002', NULL, 'Elena Santos', '+639181000002', 'verified', NULL, '2026-12-10 10:00:00'
  UNION ALL SELECT 'SNE-DEMO-0002', 'Luis Santos', 'adult', '1985-01-17', 'DEMO-A0003', NULL, 'Elena Santos', '+639181000002', 'needs_review', 'Confirm the passport number before departure.', '2026-12-10 10:05:00'
  UNION ALL SELECT 'SNE-DEMO-0002', 'Sofia Santos', 'child', '2017-09-04', 'DEMO-C0001', NULL, 'Elena Santos', '+639181000002', 'pending', NULL, NULL
  UNION ALL SELECT 'SNE-DEMO-0003', 'Juan Dela Cruz', 'adult', '1989-11-02', 'DEMO-A0004', NULL, 'Rosa Dela Cruz', '+639195000004', 'pending', NULL, NULL
  UNION ALL SELECT 'SNE-DEMO-0003', 'Mateo Dela Cruz', 'child', '2015-05-19', 'DEMO-C0002', NULL, 'Rosa Dela Cruz', '+639195000004', 'pending', NULL, NULL
  UNION ALL SELECT 'SNE-DEMO-0004', 'Aiko Tanaka', 'adult', '1990-02-12', 'DEMO-A0005', NULL, 'Ken Tanaka', '+639204000005', 'verified', NULL, '2026-12-14 09:00:00'
  UNION ALL SELECT 'SNE-DEMO-0004', 'Kenji Tanaka', 'adult', '1988-08-29', 'DEMO-A0006', NULL, 'Aiko Tanaka', '+639204000006', 'verified', NULL, '2026-12-14 09:05:00'
  UNION ALL SELECT 'SNE-DEMO-0005', 'Maria Santos', 'adult', '1987-06-23', 'DEMO-A0002', NULL, 'Elena Santos', '+639181000002', 'pending', NULL, NULL
  UNION ALL SELECT 'SNE-DEMO-0006', 'Demo Traveler', 'adult', '1992-03-14', 'DEMO-A0001', NULL, 'Alex Traveler', '+639171000001', 'verified', NULL, '2026-12-12 13:00:00'
  UNION ALL SELECT 'SNE-DEMO-0006', 'Eliza Reyes', 'adult', '1993-07-08', 'DEMO-A0007', 'Vegetarian meal', 'Alex Traveler', '+639171000001', 'needs_review', 'Confirm the dietary request with the traveler.', '2026-12-12 13:05:00'
  UNION ALL SELECT 'SNE-DEMO-0006', 'Theo Reyes', 'child', '2018-04-21', 'DEMO-C0003', NULL, 'Alex Traveler', '+639171000001', 'pending', NULL, NULL
  UNION ALL SELECT 'SNE-DEMO-0007', 'Juan Dela Cruz', 'adult', '1989-11-02', 'DEMO-A0004', NULL, 'Rosa Dela Cruz', '+639195000004', 'pending', NULL, NULL
) AS sample
JOIN bookings b ON b.invoice_ref = sample.invoice_ref
JOIN users director ON director.email = 'director@sevennations.test' AND director.role = 'director'
WHERE NOT EXISTS (
  SELECT 1 FROM passengers existing
  WHERE existing.booking_id = b.booking_id
    AND existing.full_name = sample.full_name
    AND existing.passenger_type = sample.passenger_type
);

UPDATE departure_schedules d
JOIN bookings seeded ON seeded.schedule_id = d.schedule_id
SET d.slots_remaining = GREATEST(0, d.total_slots - (
  SELECT COALESCE(SUM(active.num_adults + active.num_children), 0)
  FROM bookings active
  WHERE active.schedule_id = d.schedule_id AND active.status <> 'cancelled'
))
WHERE seeded.invoice_ref LIKE 'SNE-DEMO-%';
