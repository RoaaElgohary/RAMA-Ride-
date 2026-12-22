-- Run ONCE on an existing rama_ride database before starting the updated backend.
USE rama_ride;

CREATE TABLE IF NOT EXISTS drivers (
  id VARCHAR(36) PRIMARY KEY,
  full_name VARCHAR(140) NOT NULL,
  phone VARCHAR(40) NULL,
  photo LONGTEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Preserve existing driver profiles and their IDs, then move booking references
-- from users to the dedicated drivers table (drivers are not login accounts).
INSERT IGNORE INTO drivers (id, full_name, phone, photo)
SELECT id, full_name, phone, photo FROM users WHERE role='driver';

ALTER TABLE trips
  ADD COLUMN bus_name VARCHAR(100) NULL,
  ADD COLUMN plate_letters VARCHAR(20) NULL,
  ADD COLUMN plate_numbers VARCHAR(20) NULL,
  ADD COLUMN driver_id VARCHAR(36) NULL;

ALTER TABLE bookings DROP FOREIGN KEY fk_bookings_driver;
ALTER TABLE reviews DROP FOREIGN KEY fk_reviews_driver;
ALTER TABLE bookings ADD CONSTRAINT fk_bookings_driver
  FOREIGN KEY (driver_id) REFERENCES drivers(id);
ALTER TABLE reviews ADD CONSTRAINT fk_reviews_driver
  FOREIGN KEY (driver_id) REFERENCES drivers(id);

-- Remove old driver login rows only after their profile data and booking links
-- have been copied to the dedicated drivers table.
DELETE FROM users WHERE role='driver';

-- Seed driver profiles and assign bus/driver information to the sample routes.
INSERT IGNORE INTO drivers (id,full_name,phone) VALUES
('DRV-RAMA-01','Ahmed Hassan','01000000001'),
('DRV-RAMA-02','Mohamed Ali','01000000002'),
('DRV-RAMA-03','Mahmoud Samir','01000000003');

UPDATE trips SET bus_name='RAMA City Bus',plate_letters='د م ب',plate_numbers='1234',driver_id='DRV-RAMA-01' WHERE id='R1';
UPDATE trips SET bus_name='RAMA Express',plate_letters='د م ب',plate_numbers='2345',driver_id='DRV-RAMA-02' WHERE id='R2';
UPDATE trips SET bus_name='RAMA Mini Bus',plate_letters='د م ب',plate_numbers='3456',driver_id='DRV-RAMA-03' WHERE id='R3';
UPDATE trips SET bus_name='RAMA City Bus',plate_letters='د م ب',plate_numbers='4567',driver_id='DRV-RAMA-01' WHERE id='R4';
UPDATE trips SET bus_name='RAMA Express',plate_letters='د م ب',plate_numbers='5678',driver_id='DRV-RAMA-02' WHERE id='R5';
UPDATE trips SET bus_name='RAMA Mini Bus',plate_letters='د م ب',plate_numbers='6789',driver_id='DRV-RAMA-03' WHERE id='R6';
UPDATE trips SET bus_name='RAMA City Bus',plate_letters='د م ب',plate_numbers='7890',driver_id='DRV-RAMA-01' WHERE id='R7';

ALTER TABLE trips ADD CONSTRAINT fk_trips_driver
  FOREIGN KEY (driver_id) REFERENCES drivers(id);
