-- Policy decision (report 10.6): a PENDING request holds its table until staff
-- confirm or reject it. This prevents two requests being confirmed for the
-- same table, and rejected/cancelled bookings free the table immediately.
ALTER TABLE reservations DROP CONSTRAINT no_table_overlap;

ALTER TABLE reservations ADD CONSTRAINT no_table_overlap EXCLUDE USING gist (
  table_id WITH =,
  tstzrange(start_time, occupied_until, '[)') WITH &&
) WHERE (status IN ('pending', 'confirmed', 'seated'));
