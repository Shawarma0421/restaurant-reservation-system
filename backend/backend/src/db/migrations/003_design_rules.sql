-- Design brief (UI design p.10): "Pending requests leave capacity open until staff confirm."
-- Only committed bookings (confirmed / seated) block a table. Staff assign the table when confirming.
ALTER TABLE reservations DROP CONSTRAINT no_table_overlap;
ALTER TABLE reservations ADD CONSTRAINT no_table_overlap EXCLUDE USING gist (
  table_id WITH =,
  tstzrange(start_time, occupied_until, '[)') WITH &&
) WHERE (status IN ('confirmed', 'seated'));

UPDATE reservations SET table_id = NULL WHERE status = 'pending';

-- Named service periods, e.g. "Lunch" 12:00-15:00 and "Dinner" 18:00-22:00
ALTER TABLE branch_hours ADD COLUMN name VARCHAR(40) NOT NULL DEFAULT 'Service';

-- Restaurant photo shown on Discover and the restaurant page
ALTER TABLE restaurants ADD COLUMN image_url TEXT;

-- Human-friendly booking references: RSV-0001, RSV-0002, ...
ALTER TABLE reservations ALTER COLUMN reference TYPE VARCHAR(20);
CREATE SEQUENCE reservation_ref_seq START 1;
SELECT setval('reservation_ref_seq', GREATEST((SELECT count(*) FROM reservations), 1));