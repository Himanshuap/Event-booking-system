CREATE TABLE venues (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  city VARCHAR(100) NOT NULL,
  UNIQUE KEY uq_venues_city_name (city, name)
);

-- The physical seats of a venue. Price is in paise (integer), because decimals and money do not mix.
CREATE TABLE seats (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  venue_id BIGINT UNSIGNED NOT NULL,
  row_label VARCHAR(5) NOT NULL,
  seat_number SMALLINT UNSIGNED NOT NULL,
  category VARCHAR(50) NOT NULL,
  price_paise INT UNSIGNED NOT NULL,
  UNIQUE KEY uq_seats_position (venue_id, row_label, seat_number),
  CONSTRAINT fk_seats_venue FOREIGN KEY (venue_id) REFERENCES venues (id)
);

CREATE TABLE events (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  venue_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(200) NOT NULL,
  starts_at DATETIME NOT NULL,
  -- List of upcoming events: same order as the keyset pagination (starts_at, id)
  KEY idx_events_starts_at (starts_at, id),
  -- Events of the venues in one city, by date
  KEY idx_events_venue_starts_at (venue_id, starts_at),
  CONSTRAINT fk_events_venue FOREIGN KEY (venue_id) REFERENCES venues (id)
);

CREATE TABLE bookings (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  event_id BIGINT UNSIGNED NOT NULL,
  status ENUM('HELD', 'CONFIRMED', 'EXPIRED', 'CANCELLED') NOT NULL DEFAULT 'HELD',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  -- "My bookings", newest first
  KEY idx_bookings_user (user_id, id),
  CONSTRAINT fk_bookings_user FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT fk_bookings_event FOREIGN KEY (event_id) REFERENCES events (id)
);

-- Availability: one row per seat per event. This is the row people fight over.
CREATE TABLE event_seats (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  event_id BIGINT UNSIGNED NOT NULL,
  seat_id BIGINT UNSIGNED NOT NULL,
  status ENUM('AVAILABLE', 'HELD', 'BOOKED') NOT NULL DEFAULT 'AVAILABLE',
  held_until DATETIME(3) NULL,
  booking_id BIGINT UNSIGNED NULL,
  version INT UNSIGNED NOT NULL DEFAULT 0,
  -- Also the index for the seat map query (WHERE event_id = ?)
  UNIQUE KEY uq_event_seats (event_id, seat_id),
  -- For finding expired holds
  KEY idx_event_seats_expiry (status, held_until),
  CONSTRAINT fk_event_seats_event FOREIGN KEY (event_id) REFERENCES events (id),
  CONSTRAINT fk_event_seats_seat FOREIGN KEY (seat_id) REFERENCES seats (id),
  CONSTRAINT fk_event_seats_booking FOREIGN KEY (booking_id) REFERENCES bookings (id)
);

-- History: which seats a booking had and the price paid. Rows stay after a cancel.
CREATE TABLE booking_seats (
  booking_id BIGINT UNSIGNED NOT NULL,
  event_seat_id BIGINT UNSIGNED NOT NULL,
  price_paise INT UNSIGNED NOT NULL,
  PRIMARY KEY (booking_id, event_seat_id),
  CONSTRAINT fk_booking_seats_booking FOREIGN KEY (booking_id) REFERENCES bookings (id),
  CONSTRAINT fk_booking_seats_event_seat FOREIGN KEY (event_seat_id) REFERENCES event_seats (id)
);
