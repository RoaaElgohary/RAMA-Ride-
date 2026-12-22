-- RAMA Ride: replace the old customer type Employee with Public User.
-- Run once on an existing rama_ride database. Back up the database first.
USE rama_ride;

ALTER TABLE users MODIFY user_type ENUM('student','employee','public_user','investor') NOT NULL DEFAULT 'student';
UPDATE users SET user_type='public_user' WHERE user_type='employee';
UPDATE users SET university=NULL WHERE user_type IN ('public_user','investor') OR role IN ('admin','driver');
ALTER TABLE users MODIFY user_type ENUM('student','public_user','investor') NOT NULL DEFAULT 'student';

ALTER TABLE trips
  ADD COLUMN university VARCHAR(160) NULL,
  ADD COLUMN destination_category VARCHAR(80) NULL,
  ADD COLUMN is_public TINYINT(1) NOT NULL DEFAULT 1;

-- Associate the existing Mansoura route with its university where applicable.
UPDATE trips SET university='Mansoura University', destination_category='University & City' WHERE id='R2';
UPDATE trips SET destination_category='Transport & Public Places' WHERE id IN ('R1','R3','R4','R6','R7');
UPDATE trips SET destination_category='Intercity & Public Places' WHERE id='R5';
