USE rama_ride;

ALTER TABLE users MODIFY role ENUM('passenger','driver','employee','admin','investor') NOT NULL DEFAULT 'passenger';
ALTER TABLE users ADD COLUMN IF NOT EXISTS investor_status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending';
ALTER TABLE users ADD COLUMN IF NOT EXISTS financial_access TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS trip_date DATE NULL;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS discount_amount DECIMAL(10,2) NOT NULL DEFAULT 0;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS seat_count INT NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS booking_seats (
 id BIGINT AUTO_INCREMENT PRIMARY KEY,
 booking_id VARCHAR(40) NOT NULL,
 trip_id VARCHAR(12) NOT NULL,
 seat_number INT NOT NULL,
 UNIQUE KEY uq_trip_seat (trip_id, seat_number),
 UNIQUE KEY uq_booking_seat (booking_id, seat_number),
 CONSTRAINT fk_booking_seats_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
 CONSTRAINT fk_booking_seats_trip FOREIGN KEY (trip_id) REFERENCES trips(id)
) ENGINE=InnoDB;

-- Assign legacy confirmed bookings a unique seat so the new seat map reflects existing reservations.
INSERT IGNORE INTO booking_seats (booking_id, trip_id, seat_number)
SELECT legacy.id, legacy.trip_id, legacy.seat_number
FROM (
 SELECT b.id, b.trip_id, ROW_NUMBER() OVER (PARTITION BY b.trip_id ORDER BY b.created_at, b.id) AS seat_number
 FROM bookings b WHERE b.status='Confirmed'
) AS legacy
JOIN trips t ON t.id=legacy.trip_id
WHERE legacy.seat_number <= t.capacity;

CREATE TABLE IF NOT EXISTS conversations (
 id VARCHAR(36) PRIMARY KEY,
 conversation_type ENUM('driver','investor') NOT NULL,
 participant_user_id VARCHAR(36) NOT NULL,
 driver_id VARCHAR(36) NULL,
 other_user_id VARCHAR(36) NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uq_user_driver (participant_user_id,driver_id),
 CONSTRAINT fk_conversation_user FOREIGN KEY (participant_user_id) REFERENCES users(id),
 CONSTRAINT fk_conversation_driver FOREIGN KEY (driver_id) REFERENCES drivers(id),
 CONSTRAINT fk_conversation_other_user FOREIGN KEY (other_user_id) REFERENCES users(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS messages (
 id VARCHAR(36) PRIMARY KEY,
 conversation_id VARCHAR(36) NOT NULL,
 sender_user_id VARCHAR(36) NOT NULL,
 body VARCHAR(4000) NOT NULL,
 read_at TIMESTAMP NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX idx_messages_conversation (conversation_id,created_at),
 CONSTRAINT fk_messages_conversation FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
 CONSTRAINT fk_messages_sender FOREIGN KEY (sender_user_id) REFERENCES users(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS notifications (
 id VARCHAR(36) PRIMARY KEY,
 user_id VARCHAR(36) NOT NULL,
 title VARCHAR(180) NOT NULL,
 body VARCHAR(1000) NOT NULL,
 notification_type VARCHAR(50) NOT NULL,
 related_id VARCHAR(40) NULL,
 scheduled_key VARCHAR(120) NULL,
 read_at TIMESTAMP NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uq_notification_schedule (user_id,scheduled_key),
 INDEX idx_notifications_user (user_id,read_at,created_at),
 CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS expenses (
 id VARCHAR(36) PRIMARY KEY,
 description VARCHAR(255) NOT NULL,
 amount DECIMAL(12,2) NOT NULL,
 expense_date DATE NOT NULL,
 created_by VARCHAR(36) NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT fk_expenses_creator FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS employee_tasks (
 id VARCHAR(36) PRIMARY KEY,
 title VARCHAR(180) NOT NULL,
 description VARCHAR(1000) NULL,
 status ENUM('open','in_progress','done') NOT NULL DEFAULT 'open',
 assigned_to VARCHAR(36) NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 CONSTRAINT fk_task_employee FOREIGN KEY (assigned_to) REFERENCES users(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS audit_logs (
 id BIGINT AUTO_INCREMENT PRIMARY KEY,
 actor_id VARCHAR(36) NOT NULL,
 action VARCHAR(120) NOT NULL,
 entity_type VARCHAR(80) NOT NULL,
 entity_id VARCHAR(80) NULL,
 details JSON NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX idx_audit_actor (actor_id,created_at),
 CONSTRAINT fk_audit_actor FOREIGN KEY (actor_id) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cancellation_requests (
 id VARCHAR(36) PRIMARY KEY, booking_id VARCHAR(40) NOT NULL, user_id VARCHAR(36) NOT NULL, reason VARCHAR(500) NULL, status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending', reviewed_by VARCHAR(36) NULL, reviewed_at TIMESTAMP NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uq_booking_cancel_request (booking_id),
 CONSTRAINT fk_cancel_booking FOREIGN KEY (booking_id) REFERENCES bookings(id),
 CONSTRAINT fk_cancel_user FOREIGN KEY (user_id) REFERENCES users(id),
 CONSTRAINT fk_cancel_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id)
) ENGINE=InnoDB;

-- Customer support inbox: customers can contact Admin only; Admin can reply to all user accounts.
CREATE TABLE IF NOT EXISTS support_conversations (
 id VARCHAR(36) PRIMARY KEY,
 participant_user_id VARCHAR(36) NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 UNIQUE KEY uq_support_participant (participant_user_id),
 CONSTRAINT fk_support_participant FOREIGN KEY (participant_user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS support_messages (
 id VARCHAR(36) PRIMARY KEY,
 conversation_id VARCHAR(36) NOT NULL,
 sender_user_id VARCHAR(36) NOT NULL,
 body VARCHAR(4000) NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX idx_support_messages (conversation_id,created_at),
 CONSTRAINT fk_support_message_conversation FOREIGN KEY (conversation_id) REFERENCES support_conversations(id) ON DELETE CASCADE,
 CONSTRAINT fk_support_message_sender FOREIGN KEY (sender_user_id) REFERENCES users(id)
) ENGINE=InnoDB;
