-- Separate statements: TiDB cannot add a column and an index on it in one ALTER
ALTER TABLE events ADD COLUMN category VARCHAR(30) NOT NULL DEFAULT 'other';

-- List of upcoming events in one category: same order as the pagination, so no extra sorting
ALTER TABLE events ADD KEY idx_events_category_starts_at (category, starts_at, id);

-- "from ₹X" on the events page: finds the lowest price of a venue in the index, without reading its seats
ALTER TABLE seats ADD KEY idx_seats_venue_price (venue_id, price_paise);

-- The three demo events and two demo venues that existed before categories and the Premium tier
UPDATE events SET category = 'music' WHERE name IN ('Indie Music Night', 'Classical Concert');
UPDATE events SET category = 'comedy' WHERE name = 'Stand-up Comedy Evening';
UPDATE seats SET category = 'Premium'
WHERE category = 'VIP'
  AND venue_id IN (SELECT id FROM venues WHERE (city, name) IN (('Mumbai', 'Harbour Hall'), ('Delhi', 'Garden Theatre')));
