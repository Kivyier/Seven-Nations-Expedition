-- Snapshot of the live database schema used by the API compatibility layer.
-- Includes the demo seed data. Import only into an empty selected database.
-- Do not apply to a populated shared database.
-- MySQL dump 10.13  Distrib 8.4.3, for Win64 (x86_64)
--
-- Host: 127.0.0.1    Database: seven_nations_expedition
-- ------------------------------------------------------
-- Server version	8.0.46

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `booking_addons`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `booking_addons` (
  `addon_code` varchar(30) NOT NULL,
  `name` varchar(80) NOT NULL,
  `price` decimal(10,2) NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`addon_code`),
  CONSTRAINT `chk_addon_price` CHECK ((`price` >= 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `booking_addons`
--

LOCK TABLES `booking_addons` WRITE;
/*!40000 ALTER TABLE `booking_addons` DISABLE KEYS */;
INSERT INTO `booking_addons` VALUES ('airport_transfer','Airport transfers',600.00,1),('extra_night','Extra night stay',1900.00,1),('single_occupancy','Single-occupancy supplement',1500.00,1);
/*!40000 ALTER TABLE `booking_addons` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `booking_items`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `booking_items` (
  `item_id` int unsigned NOT NULL AUTO_INCREMENT,
  `booking_id` int unsigned NOT NULL,
  `description` varchar(120) NOT NULL,
  `quantity` smallint unsigned NOT NULL,
  `unit_price` decimal(12,2) NOT NULL,
  `line_total` decimal(12,2) NOT NULL,
  PRIMARY KEY (`item_id`),
  KEY `idx_booking_items_booking` (`booking_id`),
  CONSTRAINT `fk_booking_items_booking` FOREIGN KEY (`booking_id`) REFERENCES `bookings` (`booking_id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `chk_booking_items_amount` CHECK (((`unit_price` >= 0) and (`line_total` >= 0))),
  CONSTRAINT `chk_booking_items_quantity` CHECK ((`quantity` >= 1))
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `booking_items`
--

LOCK TABLES `booking_items` WRITE;
/*!40000 ALTER TABLE `booking_items` DISABLE KEYS */;
INSERT INTO `booking_items` VALUES (1,1,'Adult fare - The City of Freedom Expedition',1,12500.00,12500.00);
/*!40000 ALTER TABLE `booking_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `bookings`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `bookings` (
  `booking_id` int unsigned NOT NULL AUTO_INCREMENT,
  `booking_reference` varchar(20) DEFAULT NULL,
  `client_id` int unsigned NOT NULL,
  `schedule_id` int unsigned NOT NULL,
  `package_tier` enum('standard','comfort','premium') NOT NULL,
  `payment_plan` enum('full','deposit','split') NOT NULL,
  `num_adults` smallint unsigned NOT NULL,
  `num_children` smallint unsigned NOT NULL DEFAULT '0',
  `num_infants` smallint unsigned NOT NULL DEFAULT '0',
  `add_ons` json NOT NULL,
  `total_price` decimal(12,2) NOT NULL,
  `amount_due` decimal(12,2) NOT NULL,
  `balance_due` decimal(12,2) NOT NULL,
  `invoice_reference` varchar(30) DEFAULT NULL,
  `payment_deadline` datetime DEFAULT NULL,
  `status` enum('pending_payment','confirmed','completed','cancelled') NOT NULL DEFAULT 'pending_payment',
  `processed_by` int unsigned DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`booking_id`),
  UNIQUE KEY `uq_bookings_reference` (`booking_reference`),
  UNIQUE KEY `uq_bookings_invoice` (`invoice_reference`),
  KEY `idx_bookings_status_date` (`status`,`created_at`),
  KEY `fk_bookings_client` (`client_id`),
  KEY `fk_bookings_schedule` (`schedule_id`),
  KEY `fk_bookings_processor` (`processed_by`),
  KEY `fk_bookings_tier` (`package_tier`),
  CONSTRAINT `fk_bookings_client` FOREIGN KEY (`client_id`) REFERENCES `clients` (`client_id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_bookings_processor` FOREIGN KEY (`processed_by`) REFERENCES `users` (`admin_id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_bookings_schedule` FOREIGN KEY (`schedule_id`) REFERENCES `departure_schedules` (`schedule_id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_bookings_tier` FOREIGN KEY (`package_tier`) REFERENCES `package_tiers` (`tier_code`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `chk_bookings_adults` CHECK ((`num_adults` >= 1)),
  CONSTRAINT `chk_bookings_children` CHECK ((`num_children` >= 0)),
  CONSTRAINT `chk_bookings_due` CHECK (((`amount_due` >= 0) and (`balance_due` >= 0))),
  CONSTRAINT `chk_bookings_infants` CHECK ((`num_infants` >= 0)),
  CONSTRAINT `chk_bookings_total` CHECK ((`total_price` >= 0))
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `bookings`
--

LOCK TABLES `bookings` WRITE;
/*!40000 ALTER TABLE `bookings` DISABLE KEYS */;
INSERT INTO `bookings` VALUES (1,'BT-000001',1,7,'standard','full',1,0,0,'[]',12500.00,12500.00,0.00,'INV-2026-000001','2026-12-23 10:42:05','pending_payment',NULL,'2026-12-21 10:42:05');
/*!40000 ALTER TABLE `bookings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `clients`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `clients` (
  `client_id` int unsigned NOT NULL AUTO_INCREMENT,
  `full_name` varchar(100) NOT NULL,
  `email` varchar(254) NOT NULL,
  `phone` varchar(20) DEFAULT NULL,
  `id_passport` varchar(50) DEFAULT NULL,
  `dietary_req` varchar(255) DEFAULT NULL,
  `emergency_contact` varchar(255) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`client_id`),
  UNIQUE KEY `uq_clients_email` (`email`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `clients`
--

LOCK TABLES `clients` WRITE;
/*!40000 ALTER TABLE `clients` DISABLE KEYS */;
INSERT INTO `clients` VALUES (1,'Demo Daoa','customer@sevennations.local','09171234567','DEMO12345',NULL,'Emergency Contact, 09179876543','2026-12-21 10:40:16');
/*!40000 ALTER TABLE `clients` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_accounts`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_accounts` (
  `account_id` int unsigned NOT NULL AUTO_INCREMENT,
  `client_id` int unsigned NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`account_id`),
  UNIQUE KEY `uq_customer_accounts_client` (`client_id`),
  CONSTRAINT `fk_customer_accounts_client` FOREIGN KEY (`client_id`) REFERENCES `clients` (`client_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_accounts`
--

LOCK TABLES `customer_accounts` WRITE;
/*!40000 ALTER TABLE `customer_accounts` DISABLE KEYS */;
INSERT INTO `customer_accounts` VALUES (1,1,'$2y$10$SdYiqvNtn/MpiC0/Ka1j3uSIEy8ghJ.RXhz4f3Ll3q.Oxyxk5bmXK',1,'2026-12-21 10:40:16');
/*!40000 ALTER TABLE `customer_accounts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `departure_schedules`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `departure_schedules` (
  `schedule_id` int unsigned NOT NULL AUTO_INCREMENT,
  `package_id` int unsigned NOT NULL,
  `departure_date` date NOT NULL,
  `return_date` date NOT NULL,
  `slots_remaining` smallint unsigned NOT NULL,
  `is_peak_season` tinyint(1) NOT NULL DEFAULT '0',
  `surcharge_pct` decimal(5,2) NOT NULL DEFAULT '0.00',
  PRIMARY KEY (`schedule_id`),
  UNIQUE KEY `uq_schedule_package_date` (`package_id`,`departure_date`),
  CONSTRAINT `fk_schedules_package` FOREIGN KEY (`package_id`) REFERENCES `tour_packages` (`package_id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `chk_schedule_dates` CHECK ((`return_date` > `departure_date`)),
  CONSTRAINT `chk_schedule_slots` CHECK ((`slots_remaining` >= 0)),
  CONSTRAINT `chk_schedule_surcharge` CHECK ((`surcharge_pct` >= 0))
) ENGINE=InnoDB AUTO_INCREMENT=33 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `departure_schedules`
--

LOCK TABLES `departure_schedules` WRITE;
/*!40000 ALTER TABLE `departure_schedules` DISABLE KEYS */;
INSERT INTO `departure_schedules` VALUES (1,7,'2027-11-07','2027-11-11',12,0,0.00),(2,6,'2027-11-07','2027-11-10',12,0,0.00),(3,5,'2027-11-07','2027-11-11',12,0,0.00),(4,4,'2027-11-07','2027-11-09',12,0,0.00),(5,3,'2027-11-07','2027-11-10',12,0,0.00),(6,2,'2027-11-07','2027-11-10',12,0,0.00),(7,1,'2027-11-07','2027-11-09',11,0,0.00),(8,7,'2027-11-21','2027-11-25',5,0,0.00),(9,6,'2027-11-21','2027-11-24',5,0,0.00),(10,5,'2027-11-21','2027-11-25',5,0,0.00),(11,4,'2027-11-21','2027-11-23',5,0,0.00),(12,3,'2027-11-21','2027-11-24',5,0,0.00),(13,2,'2027-11-21','2027-11-24',5,0,0.00),(14,1,'2027-11-21','2027-11-23',5,0,0.00),(15,7,'2027-12-19','2027-12-23',2,1,0.00),(16,6,'2027-12-19','2027-12-22',2,1,0.00),(17,5,'2027-12-19','2027-12-23',2,1,0.00),(18,4,'2027-12-19','2027-12-21',2,1,0.00),(19,3,'2027-12-19','2027-12-22',2,1,0.00),(20,2,'2027-12-19','2027-12-22',2,1,0.00),(21,1,'2027-12-19','2027-12-21',2,1,0.00);
UPDATE `departure_schedules` SET `surcharge_pct` = 25.00 WHERE `schedule_id` IN (15, 17, 18, 19);
UPDATE `departure_schedules` SET `surcharge_pct` = 24.85 WHERE `schedule_id` = 16;
UPDATE `departure_schedules` SET `surcharge_pct` = 25.33 WHERE `schedule_id` = 20;
UPDATE `departure_schedules` SET `surcharge_pct` = 24.80 WHERE `schedule_id` = 21;
/*!40000 ALTER TABLE `departure_schedules` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `inquiries`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `inquiries` (
  `inquiry_id` int unsigned NOT NULL AUTO_INCREMENT,
  `client_id` int unsigned NOT NULL,
  `region_id` int unsigned DEFAULT NULL,
  `message` text NOT NULL,
  `status` enum('new','in_progress','resolved') NOT NULL DEFAULT 'new',
  `submitted_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`inquiry_id`),
  KEY `idx_inquiries_status_date` (`status`,`submitted_at`),
  KEY `fk_inquiries_client` (`client_id`),
  KEY `fk_inquiries_region` (`region_id`),
  CONSTRAINT `fk_inquiries_client` FOREIGN KEY (`client_id`) REFERENCES `clients` (`client_id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_inquiries_region` FOREIGN KEY (`region_id`) REFERENCES `regions` (`region_id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inquiries`
--

LOCK TABLES `inquiries` WRITE;
/*!40000 ALTER TABLE `inquiries` DISABLE KEYS */;
/*!40000 ALTER TABLE `inquiries` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `package_tiers`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `package_tiers` (
  `tier_code` enum('standard','comfort','premium') NOT NULL,
  `name` varchar(30) NOT NULL,
  `price_modifier` decimal(10,2) NOT NULL DEFAULT '0.00',
  PRIMARY KEY (`tier_code`),
  CONSTRAINT `chk_tier_price` CHECK ((`price_modifier` >= 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `package_tiers`
--

LOCK TABLES `package_tiers` WRITE;
/*!40000 ALTER TABLE `package_tiers` DISABLE KEYS */;
INSERT INTO `package_tiers` VALUES ('standard','Standard',0.00),('comfort','Comfort',1800.00),('premium','Premium',3500.00);
/*!40000 ALTER TABLE `package_tiers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `passengers`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `passengers` (
  `passenger_id` int unsigned NOT NULL AUTO_INCREMENT,
  `booking_id` int unsigned NOT NULL,
  `full_name` varchar(100) NOT NULL,
  `passenger_type` enum('adult','child','infant') NOT NULL,
  `birthdate` date DEFAULT NULL,
  `id_passport` varchar(50) DEFAULT NULL,
  `dietary_req` varchar(255) DEFAULT NULL,
  `emergency_contact` varchar(255) DEFAULT NULL,
  `emergency_phone` varchar(30) DEFAULT NULL,
  `verification_status` enum('pending','verified','needs_review') NOT NULL DEFAULT 'pending',
  `verification_note` varchar(500) DEFAULT NULL,
  `reviewed_at` datetime DEFAULT NULL,
  `reviewed_by` int unsigned DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`passenger_id`),
  KEY `idx_passengers_booking` (`booking_id`),
  KEY `idx_passengers_reviewer` (`reviewed_by`),
  CONSTRAINT `fk_passengers_reviewer` FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`admin_id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_passengers_booking` FOREIGN KEY (`booking_id`) REFERENCES `bookings` (`booking_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `passengers`
--

LOCK TABLES `passengers` WRITE;
/*!40000 ALTER TABLE `passengers` DISABLE KEYS */;
INSERT INTO `passengers` (`passenger_id`,`booking_id`,`full_name`,`passenger_type`,`birthdate`,`id_passport`,`dietary_req`,`emergency_contact`,`emergency_phone`,`verification_status`,`verification_note`,`reviewed_at`,`reviewed_by`,`created_at`,`updated_at`)
VALUES (1,1,'Demo Customer','adult',NULL,'DEMO12345',NULL,'Emergency Contact, 09179876543',NULL,'pending',NULL,NULL,NULL,'2026-12-21 10:42:05','2026-12-21 10:42:05');
/*!40000 ALTER TABLE `passengers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `payments`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `payments` (
  `payment_id` int unsigned NOT NULL AUTO_INCREMENT,
  `booking_id` int unsigned NOT NULL,
  `method` enum('gcash','maya','card','manual_proof') NOT NULL,
  `amount` decimal(12,2) NOT NULL,
  `proof_file` varchar(255) DEFAULT NULL,
  `verified_by` int unsigned DEFAULT NULL,
  `status` enum('pending','verified','rejected') NOT NULL DEFAULT 'pending',
  `paid_at` datetime DEFAULT NULL,
  PRIMARY KEY (`payment_id`),
  KEY `idx_payments_booking_status` (`booking_id`,`status`),
  KEY `fk_payments_verifier` (`verified_by`),
  CONSTRAINT `fk_payments_booking` FOREIGN KEY (`booking_id`) REFERENCES `bookings` (`booking_id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_payments_verifier` FOREIGN KEY (`verified_by`) REFERENCES `users` (`admin_id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `chk_payments_amount` CHECK ((`amount` >= 0))
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `payments`
--

LOCK TABLES `payments` WRITE;
/*!40000 ALTER TABLE `payments` DISABLE KEYS */;
INSERT INTO `payments` VALUES (1,1,'gcash',12500.00,NULL,NULL,'pending',NULL);
/*!40000 ALTER TABLE `payments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `regions`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `regions` (
  `region_id` int unsigned NOT NULL AUTO_INCREMENT,
  `slug` varchar(30) NOT NULL,
  `name` varchar(50) NOT NULL,
  `element` varchar(30) NOT NULL,
  `description` text NOT NULL,
  `hero_image` varchar(255) NOT NULL,
  PRIMARY KEY (`region_id`),
  UNIQUE KEY `uq_regions_slug` (`slug`),
  UNIQUE KEY `uq_regions_name` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `regions`
--

LOCK TABLES `regions` WRITE;
/*!40000 ALTER TABLE `regions` DISABLE KEYS */;
INSERT INTO `regions` VALUES (1,'mondstadt','Mondstadt','Anemo','The City of Freedom expedition.','image/hero.jpg'),(2,'liyue','Liyue','Geo','The Harbor of Stone and Commerce expedition.','image/hero.jpg'),(3,'inazuma','Inazuma','Electro','The Realm of Eternal Thunder expedition.','image/hero.jpg'),(4,'sumeru','Sumeru','Dendro','The City of Wisdom and Rainforest Retreat.','image/hero.jpg'),(5,'fontaine','Fontaine','Hydro','The Capital of Justice, Steam, and Aquanics.','image/hero.jpg'),(6,'natlan','Natlan','Pyro','The Land of Ash, Hot Springs, and Valor.','image/hero.jpg'),(7,'snezhnaya','Snezhnaya','Cryo','The Eternal White Tundra expedition.','image/hero.jpg');
/*!40000 ALTER TABLE `regions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `tour_packages`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `tour_packages` (
  `package_id` int unsigned NOT NULL AUTO_INCREMENT,
  `region_id` int unsigned NOT NULL,
  `package_key` varchar(20) NOT NULL,
  `package_code` varchar(20) NOT NULL,
  `name` varchar(100) NOT NULL,
  `duration_days` tinyint unsigned NOT NULL,
  `base_price` decimal(10,2) NOT NULL,
  `peak_price` decimal(10,2) NOT NULL,
  `theme` varchar(50) NOT NULL,
  `max_slots` smallint unsigned NOT NULL DEFAULT '20',
  `description` text NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`package_id`),
  UNIQUE KEY `uq_packages_key` (`package_key`),
  UNIQUE KEY `uq_packages_code` (`package_code`),
  KEY `fk_packages_region` (`region_id`),
  CONSTRAINT `fk_packages_region` FOREIGN KEY (`region_id`) REFERENCES `regions` (`region_id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `chk_packages_base_price` CHECK ((`base_price` >= 0)),
  CONSTRAINT `chk_packages_capacity` CHECK ((`max_slots` >= 1)),
  CONSTRAINT `chk_packages_duration` CHECK ((`duration_days` >= 1)),
  CONSTRAINT `chk_packages_peak_price` CHECK ((`peak_price` >= 0))
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `tour_packages`
--

LOCK TABLES `tour_packages` WRITE;
/*!40000 ALTER TABLE `tour_packages` DISABLE KEYS */;
INSERT INTO `tour_packages` VALUES (1,1,'mond','MOND-01','The City of Freedom Expedition',3,12500.00,15600.00,'Culture & Exploration',20,'Guided 3D2N expedition through Mondstadt.',1),(2,2,'liyue','LIYU-02','The Harbor of Stone and Commerce',4,15000.00,18800.00,'Culture & Cuisine',20,'Guided 4D3N expedition through Liyue.',1),(3,3,'inazuma','INAZ-03','The Realm of Eternal Thunder',4,18000.00,22500.00,'Culture & Islands',20,'Guided 4D3N expedition through Inazuma.',1),(4,4,'sumeru','SUME-04','The City of Wisdom & Rainforest Retreat',3,14000.00,17500.00,'Rainforest & Discovery',20,'Guided 3D2N expedition through Sumeru.',1),(5,5,'fontaine','FONT-05','The Capital of Justice, Steam, and Aquanics',5,20000.00,25000.00,'Culture & Architecture',20,'Guided 5D4N expedition through Fontaine.',1),(6,6,'natlan','NATL-06','The Land of Ash, Hot Springs, and Valor',4,16500.00,20600.00,'Adventure & Hot Springs',20,'Guided 4D3N expedition through Natlan.',1),(7,7,'snezhnaya','SNEZ-07','The Eternal White Tundra',5,22000.00,27500.00,'Winter & Exploration',20,'Guided 5D4N expedition through Snezhnaya.',1);
/*!40000 ALTER TABLE `tour_packages` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `admin_id` int unsigned NOT NULL AUTO_INCREMENT,
  `username` varchar(50) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `email` varchar(254) NOT NULL,
  `role` enum('super_admin','travel_agent','accounting','tour_guide','director') NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`admin_id`),
  UNIQUE KEY `uq_users_username` (`username`),
  UNIQUE KEY `uq_users_email` (`email`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES (1,'director','$2y$10$L5jdHiSOcxmX8hjW6goIaO/KSbg.9fzMN1yWnZDMdPeddJd/NQCB2','director@sevennations.local','director',1,'2026-12-21 10:40:17');
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-21 11:51:44
