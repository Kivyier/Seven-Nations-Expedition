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

-- Local demo accounts: traveler@example.com / Travel2026; director@sevennations.test / Director2026
INSERT IGNORE INTO users (user_id, username, password_hash, email, role) VALUES
(1,'traveler@example.com','$2y$10$jwVHD8WLm6.xRxSDGpB4L.CMwdxHAwQPvmjSSLQOTWWPbhZK5peMe','traveler@example.com','customer'),
(2,'director@sevennations.test','$2y$10$j76EjJjn/O0tGHeZrkza1u63V3.EjKHYIywdWEZF68c8i6U/9Gpiq','director@sevennations.test','director');
INSERT IGNORE INTO clients (user_id, full_name, email, phone) VALUES (1,'Demo Traveler','traveler@example.com','+639171234567');

INSERT IGNORE INTO tour_packages (package_id, region_id, package_code, name, duration_days, base_price, peak_surcharge_pct, theme, max_slots, description, is_active) VALUES
(1,1,'MOND-01','The City of Freedom Expedition',3,12500,25,'Anemo',20,'Three days exploring Mondstadt.',TRUE),
(2,2,'LIYU-02','The Harbor of Stone and Commerce',4,15000,25,'Geo',20,'Four days in Liyue Harbor.',TRUE),
(3,3,'INAZ-03','The Realm of Eternal Thunder',4,18000,25,'Electro',20,'Four days discovering Inazuma.',TRUE),
(4,4,'SUME-04','The City of Wisdom & Rainforest Retreat',3,14000,25,'Dendro',20,'Three days in Sumeru.',TRUE),
(5,5,'FONT-05','The Capital of Justice, Steam, and Aquanics',5,20000,25,'Hydro',20,'Five days in Fontaine.',TRUE),
(6,6,'NATL-06','The Land of Ash, Hot Springs, and Valor',4,16500,25,'Pyro',20,'Four days in Natlan.',TRUE),
(7,7,'SNEZ-07','The Eternal White Tundra',5,22000,25,'Cryo',20,'Five days in Snezhnaya.',TRUE);

INSERT IGNORE INTO departure_schedules (package_id, departure_date, return_date, total_slots, slots_remaining, booking_deadline, status, is_peak_season, surcharge_pct) VALUES
(1,'2027-01-09','2027-01-11',12,12,'2026-12-20 23:59:00','open',FALSE,0),
(2,'2027-02-06','2027-02-09',8,8,'2027-01-07 23:59:00','open',FALSE,0),
(3,'2027-01-09','2027-01-12',12,12,'2026-12-10 23:59:00','open',TRUE,25),
(4,'2027-03-06','2027-03-08',5,5,'2027-02-04 23:59:00','open',FALSE,0),
(5,'2027-02-20','2027-02-24',12,12,'2027-01-21 23:59:00','open',TRUE,25),
(6,'2027-03-20','2027-03-23',12,12,'2027-02-18 23:59:00','open',FALSE,0),
(7,'2027-04-10','2027-04-14',8,8,'2027-03-11 23:59:00','open',FALSE,0);

INSERT IGNORE INTO bookings
  (booking_id, client_id, schedule_id, invoice_ref, package_tier, num_adults, num_children,
   num_infants, total_price, status, payment_deadline, created_at)
SELECT 1, c.client_id, d.schedule_id, 'SNE-DEMO-0001', 'standard', 1, 0, 0,
       p.base_price, 'pending', DATE_SUB(CONCAT(d.departure_date, ' 00:00:00'), INTERVAL 30 DAY),
       '2026-12-01 09:00:00'
FROM clients c
JOIN departure_schedules d ON d.package_id = 6 AND d.departure_date = '2027-03-20'
JOIN tour_packages p ON p.package_id = d.package_id
WHERE c.email = 'traveler@example.com';

INSERT IGNORE INTO booking_line_items
  (line_item_id, booking_id, item_type, description, quantity, unit_price, subtotal)
SELECT 1, booking_id, 'package', 'NATL-06 departure 2027-03-20', 1, total_price, total_price
FROM bookings WHERE invoice_ref = 'SNE-DEMO-0001';

INSERT IGNORE INTO passengers
  (passenger_id, booking_id, full_name, passenger_type, birthdate, id_passport, dietary_req, emergency_contact)
SELECT 1, booking_id, 'Demo Traveler', 'adult', '2000-01-01', 'DEMO1234', NULL, 'Demo Emergency Contact'
FROM bookings WHERE invoice_ref = 'SNE-DEMO-0001';
