USE rama_ride;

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
  CONSTRAINT fk_investor_profile_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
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
  INDEX idx_investor_vehicles_owner (investor_user_id),
  CONSTRAINT fk_investor_vehicle_user FOREIGN KEY (investor_user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
