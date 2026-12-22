USE rama_ride;

-- RAMA Ride has no Employee account type. Convert any legacy employee accounts
-- into ordinary Public User accounts before removing the legacy enum value.
UPDATE users SET role='passenger', user_type='public_user' WHERE role='employee';

ALTER TABLE users
  MODIFY role ENUM('passenger','driver','admin','investor') NOT NULL DEFAULT 'passenger',
  MODIFY user_type ENUM('student','public_user','investor') NOT NULL DEFAULT 'student';

-- Driver ownership is already represented by driver_profiles.has_own_vehicle.
-- Keep it explicit and indexed for the Admin dashboard's live fleet summary.
ALTER TABLE driver_profiles
  ADD INDEX IF NOT EXISTS idx_driver_profiles_vehicle_ownership (has_own_vehicle, approval_status);
