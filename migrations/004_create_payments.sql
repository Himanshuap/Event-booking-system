-- One Razorpay order per booking (the mock provider does not use this table)
CREATE TABLE payments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  booking_id BIGINT UNSIGNED NOT NULL,
  razorpay_order_id VARCHAR(64) NOT NULL,
  -- Known only after the customer has paid
  razorpay_payment_id VARCHAR(64) NULL,
  razorpay_refund_id VARCHAR(64) NULL,
  amount_paise INT UNSIGNED NOT NULL,
  status ENUM('CREATED', 'PAID', 'REFUND_PENDING', 'REFUNDED') NOT NULL DEFAULT 'CREATED',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_payments_booking (booking_id),
  UNIQUE KEY uq_payments_order (razorpay_order_id),
  -- For finding refunds that must be tried again
  KEY idx_payments_status (status, updated_at),
  CONSTRAINT fk_payments_booking FOREIGN KEY (booking_id) REFERENCES bookings (id)
);

-- Razorpay may send the same event more than once. The primary key lets us process it only once.
CREATE TABLE webhook_events (
  event_id VARCHAR(100) PRIMARY KEY,
  event_type VARCHAR(100) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
