CREATE DATABASE IF NOT EXISTS rama_ride CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE rama_ride;

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(36) PRIMARY KEY,
  full_name VARCHAR(140) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  phone VARCHAR(40) NULL,
  university VARCHAR(160) NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('passenger','driver','admin','investor') NOT NULL DEFAULT 'passenger',
  user_type ENUM('student','public_user','investor') NOT NULL DEFAULT 'student',
  investor_type ENUM('money','bus') NULL,
  photo LONGTEXT NULL,
  points INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_users_role (role),
  INDEX idx_users_type (user_type)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS drivers (
  id VARCHAR(36) PRIMARY KEY,
  full_name VARCHAR(140) NOT NULL,
  phone VARCHAR(40) NULL,
  photo LONGTEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS trips (
  id VARCHAR(12) PRIMARY KEY,
  origin VARCHAR(120) NOT NULL,
  destination VARCHAR(120) NOT NULL,
  duration VARCHAR(50) NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  distance VARCHAR(40) NOT NULL,
  capacity INT NOT NULL DEFAULT 14,
  departure_time VARCHAR(40) NOT NULL,
  bus_name VARCHAR(100) NULL,
  plate_letters VARCHAR(20) NULL,
  plate_numbers VARCHAR(20) NULL,
  driver_id VARCHAR(36) NULL,
  university VARCHAR(160) NULL,
  destination_category VARCHAR(80) NULL,
  is_public TINYINT(1) NOT NULL DEFAULT 1,
  CONSTRAINT fk_trips_driver FOREIGN KEY (driver_id) REFERENCES drivers(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS bookings (
  id VARCHAR(40) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  trip_id VARCHAR(12) NOT NULL,
  driver_id VARCHAR(36) NULL,
  ticket_code VARCHAR(50) NOT NULL UNIQUE,
  payment_method VARCHAR(40) NOT NULL DEFAULT 'Cash',
  payment_status VARCHAR(80) NOT NULL DEFAULT 'Pay on arrival',
  status ENUM('Confirmed','Completed','Cancelled') NOT NULL DEFAULT 'Confirmed',
  total_price DECIMAL(10,2) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at TIMESTAMP NULL,
  cancelled_at TIMESTAMP NULL,
  CONSTRAINT fk_bookings_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_bookings_trip FOREIGN KEY (trip_id) REFERENCES trips(id),
  CONSTRAINT fk_bookings_driver FOREIGN KEY (driver_id) REFERENCES drivers(id),
  INDEX idx_bookings_user (user_id),
  INDEX idx_bookings_trip_status (trip_id,status),
  INDEX idx_bookings_driver (driver_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reviews (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  review_type ENUM('trip','driver') NOT NULL,
  booking_id VARCHAR(40) NULL,
  driver_id VARCHAR(36) NULL,
  score TINYINT NOT NULL,
  comment VARCHAR(1000) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_reviews_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_reviews_booking FOREIGN KEY (booking_id) REFERENCES bookings(id),
  CONSTRAINT fk_reviews_driver FOREIGN KEY (driver_id) REFERENCES drivers(id),
  CONSTRAINT chk_review_score CHECK (score BETWEEN 1 AND 5),
  UNIQUE KEY uq_trip_review (user_id, booking_id),
  UNIQUE KEY uq_driver_review (user_id, driver_id),
  INDEX idx_reviews_type (review_type)
) ENGINE=InnoDB;
