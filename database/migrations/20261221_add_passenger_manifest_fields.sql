-- Back up seven_nations_expedition, then run this once against the existing database.
USE `seven_nations_expedition`;

ALTER TABLE `passengers`
  ADD COLUMN `passenger_type` ENUM('adult','child','infant') NULL AFTER `full_name`,
  ADD COLUMN `birthdate` DATE NULL AFTER `passenger_type`,
  ADD COLUMN `emergency_phone` VARCHAR(30) NULL AFTER `emergency_contact`,
  ADD COLUMN `verification_status` ENUM('pending','verified','needs_review') NOT NULL DEFAULT 'pending' AFTER `emergency_phone`,
  ADD COLUMN `verification_note` VARCHAR(500) NULL AFTER `verification_status`,
  ADD COLUMN `reviewed_at` DATETIME NULL AFTER `verification_note`,
  ADD COLUMN `reviewed_by` INT UNSIGNED NULL AFTER `reviewed_at`;

UPDATE `passengers` p
JOIN (
  SELECT passenger_id, booking_id,
         ROW_NUMBER() OVER (PARTITION BY booking_id ORDER BY passenger_id) AS passenger_order
  FROM `passengers`
) ranked ON ranked.passenger_id = p.passenger_id
JOIN `bookings` b ON b.booking_id = p.booking_id
SET p.passenger_type = CASE
  WHEN ranked.passenger_order <= b.num_adults THEN 'adult'
  WHEN ranked.passenger_order <= b.num_adults + b.num_children THEN 'child'
  ELSE 'infant'
END;

ALTER TABLE `passengers`
  MODIFY COLUMN `passenger_type` ENUM('adult','child','infant') NOT NULL,
  ADD KEY `idx_passengers_reviewer` (`reviewed_by`),
  ADD CONSTRAINT `fk_passengers_reviewer`
    FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`admin_id`)
    ON DELETE SET NULL ON UPDATE CASCADE;
