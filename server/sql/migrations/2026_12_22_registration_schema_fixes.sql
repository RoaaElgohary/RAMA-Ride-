USE rama_ride;

-- Registration tables required by the Investor and Driver onboarding forms.
-- Every statement is safe to re-run on an existing installation.
CREATE TABLE IF NOT EXISTS investor_profiles (
  user_id VARCHAR(36) PRIMARY KEY,
  city VARCHAR(100) NOT NULL,
  national_id VARCHAR(40) NOT NULL,
  cv_file LONGTEXT NULL,
  company_name VARCHAR(180) NULL,
  company_location VARCHAR(255) NULL,
  investment_amount DECIMAL(14,2) NULL,
  proposed_profit_share DECIMAL(5,2) NULL,
  investment_type VARCHAR(80) NULL,
  investment_duration VARCHAR(100) NULL,
  investment_experience VARCHAR(500) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_investor_profile_user_v2 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS investor_vehicles (
  id VARCHAR(36) PRIMARY KEY,
  investor_user_id VARCHAR(36) NOT NULL,
  brand VARCHAR(100) NOT NULL,
  model VARCHAR(100) NOT NULL,
  vehicle_type VARCHAR(80) NOT NULL,
  manufacture_year SMALLINT NOT NULL,
  plate_number VARCHAR(40) NOT NULL,
  seats SMALLINT NOT NULL,
  license_start DATE NOT NULL,
  license_end DATE NOT NULL,
  vehicle_photo LONGTEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_investor_vehicles_owner_v2 (investor_user_id),
  CONSTRAINT fk_investor_vehicle_user_v2 FOREIGN KEY (investor_user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS driver_profiles (
  user_id VARCHAR(36) PRIMARY KEY,
  city VARCHAR(100) NOT NULL,
  national_id VARCHAR(40) NOT NULL,
  address VARCHAR(255) NOT NULL,
  cv_file LONGTEXT NULL,
  license_number VARCHAR(100) NOT NULL,
  license_image LONGTEXT NOT NULL,
  license_expiry DATE NOT NULL,
  experience_years INT NOT NULL DEFAULT 0,
  has_own_vehicle TINYINT(1) NOT NULL DEFAULT 0,
  bus_license VARCHAR(100) NULL,
  bus_type VARCHAR(80) NULL,
  plate_letters VARCHAR(30) NULL,
  plate_numbers VARCHAR(30) NULL,
  bus_model VARCHAR(80) NULL,
  vehicle_number VARCHAR(80) NULL,
  bus_photo LONGTEXT NULL,
  approval_status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_driver_profile_user_v2 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS driver_vehicles (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  vehicle_type VARCHAR(80) NOT NULL,
  model VARCHAR(80) NULL,
  plate_letters VARCHAR(30) NOT NULL,
  plate_numbers VARCHAR(30) NOT NULL,
  capacity INT NOT NULL DEFAULT 14,
  city VARCHAR(100) NOT NULL DEFAULT 'Damietta',
  monthly_price DECIMAL(10,2) NOT NULL DEFAULT 0,
  yearly_price DECIMAL(10,2) NOT NULL DEFAULT 0,
  photo LONGTEXT NULL,
  status ENUM('available','unavailable','maintenance') NOT NULL DEFAULT 'available',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_driver_vehicle_plate_v2 (plate_letters, plate_numbers)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS driver_vehicle_subscriptions (
  id VARCHAR(36) PRIMARY KEY,
  vehicle_id VARCHAR(36) NOT NULL,
  driver_user_id VARCHAR(36) NOT NULL,
  duration ENUM('monthly','yearly') NOT NULL,
  starts_at DATE NOT NULL,
  ends_at DATE NOT NULL,
  amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  status ENUM('active','expired','cancelled') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_vehicle_subscription_dates_v2 (vehicle_id, starts_at, ends_at, status),
  CONSTRAINT fk_dvs_vehicle_v2 FOREIGN KEY (vehicle_id) REFERENCES driver_vehicles(id),
  CONSTRAINT fk_dvs_driver_v2 FOREIGN KEY (driver_user_id) REFERENCES users(id)
) ENGINE=InnoDB;

-- Driver workspace columns and supporting tables used by its API routes.
ALTER TABLE trips ADD COLUMN IF NOT EXISTS driver_status ENUM('Upcoming','In Progress','Completed','Cancelled') NOT NULL DEFAULT 'Upcoming';
ALTER TABLE trips ADD COLUMN IF NOT EXISTS actual_arrival_at DATETIME NULL;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS boarded_at DATETIME NULL;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS boarding_status ENUM('Not Boarded','Boarded') NOT NULL DEFAULT 'Not Boarded';

CREATE TABLE IF NOT EXISTS driver_earnings (
  id VARCHAR(36) PRIMARY KEY,
  driver_user_id VARCHAR(36) NOT NULL,
  trip_id VARCHAR(12) NOT NULL,
  amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  payment_status ENUM('Pending','Paid') NOT NULL DEFAULT 'Pending',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_driver_trip_earning_v2 (driver_user_id, trip_id),
  CONSTRAINT fk_de_user_v2 FOREIGN KEY (driver_user_id) REFERENCES users(id),
  CONSTRAINT fk_de_trip_v2 FOREIGN KEY (trip_id) REFERENCES trips(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS driver_support_reports (
  id VARCHAR(36) PRIMARY KEY,
  driver_user_id VARCHAR(36) NOT NULL,
  category ENUM('Technical Support','Lost Items','Trip Issues','Maintenance Requests') NOT NULL,
  description VARCHAR(3000) NOT NULL,
  status ENUM('Submitted','Under Review','In Progress','Resolved','Rejected') NOT NULL DEFAULT 'Submitted',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_dsr_driver_v2 (driver_user_id, created_at),
  CONSTRAINT fk_dsr_user_v2 FOREIGN KEY (driver_user_id) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS driver_admin_messages (
  id VARCHAR(36) PRIMARY KEY,
  driver_user_id VARCHAR(36) NOT NULL,
  sender_user_id VARCHAR(36) NOT NULL,
  body VARCHAR(4000) NOT NULL,
  attachment LONGTEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_dam_driver_v2 (driver_user_id, created_at),
  CONSTRAINT fk_dam_driver_v2 FOREIGN KEY (driver_user_id) REFERENCES users(id),
  CONSTRAINT fk_dam_sender_v2 FOREIGN KEY (sender_user_id) REFERENCES users(id)
) ENGINE=InnoDB;
