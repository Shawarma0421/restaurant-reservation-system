-- Needed for the "no overlapping confirmed bookings on the same table" constraint
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ---------- Enums ----------
CREATE TYPE user_role AS ENUM ('customer', 'staff', 'manager', 'admin');
CREATE TYPE restaurant_status AS ENUM ('pending', 'active', 'suspended');
CREATE TYPE reservation_status AS ENUM (
  'pending', 'confirmed', 'rejected', 'cancelled', 'seated', 'completed', 'no_show'
);

-- ---------- Users ----------
CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  full_name     VARCHAR(100) NOT NULL,
  email         VARCHAR(255) NOT NULL,
  phone         VARCHAR(30),
  password_hash TEXT NOT NULL,
  role          user_role NOT NULL DEFAULT 'customer',
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_lower_idx ON users (LOWER(email));

CREATE TABLE password_reset_tokens (
  id         SERIAL PRIMARY KEY,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ
);

-- ---------- Restaurants & branches ----------
CREATE TABLE restaurants (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(150) NOT NULL,
  cuisine     VARCHAR(80),
  description TEXT,
  status      restaurant_status NOT NULL DEFAULT 'pending',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE branches (
  id            SERIAL PRIMARY KEY,
  restaurant_id INT NOT NULL REFERENCES restaurants(id) ON DELETE RESTRICT,
  name          VARCHAR(150) NOT NULL,
  address       TEXT,
  city          VARCHAR(80),
  phone         VARCHAR(30),
  timezone      VARCHAR(50) NOT NULL DEFAULT 'Asia/Kuala_Lumpur',
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,

  -- Booking rules (US-12)
  auto_confirm               BOOLEAN NOT NULL DEFAULT FALSE,
  slot_interval_minutes      INT NOT NULL DEFAULT 30  CHECK (slot_interval_minutes > 0),
  default_duration_minutes   INT NOT NULL DEFAULT 90  CHECK (default_duration_minutes > 0),
  turnaround_buffer_minutes  INT NOT NULL DEFAULT 0   CHECK (turnaround_buffer_minutes >= 0),
  booking_window_days        INT NOT NULL DEFAULT 30  CHECK (booking_window_days > 0),
  min_notice_minutes         INT NOT NULL DEFAULT 60  CHECK (min_notice_minutes >= 0),
  max_party_size             INT NOT NULL DEFAULT 10  CHECK (max_party_size > 0),
  cancellation_cutoff_hours  INT NOT NULL DEFAULT 2   CHECK (cancellation_cutoff_hours >= 0),
  no_show_grace_minutes      INT NOT NULL DEFAULT 15  CHECK (no_show_grace_minutes >= 0),

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX branches_restaurant_idx ON branches (restaurant_id);

-- Opening hours: one or more service periods per weekday (0 = Sunday)
CREATE TABLE branch_hours (
  id          SERIAL PRIMARY KEY,
  branch_id   INT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  open_time   TIME NOT NULL,
  close_time  TIME NOT NULL,
  CHECK (close_time > open_time)
);
CREATE INDEX branch_hours_branch_idx ON branch_hours (branch_id, day_of_week);

-- Staff / manager assignment to branches (restaurant scope)
CREATE TABLE branch_staff (
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  branch_id  INT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, branch_id)
);

-- ---------- Tables ----------
CREATE TABLE dining_tables (
  id        SERIAL PRIMARY KEY,
  branch_id INT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  label     VARCHAR(30) NOT NULL,
  capacity  INT NOT NULL CHECK (capacity > 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (branch_id, label)
);

-- ---------- Reservations ----------
CREATE TABLE reservations (
  id               SERIAL PRIMARY KEY,
  reference        VARCHAR(12) NOT NULL UNIQUE,
  customer_id      INT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  branch_id        INT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  table_id         INT REFERENCES dining_tables(id) ON DELETE RESTRICT,
  party_size       INT NOT NULL CHECK (party_size > 0),
  start_time       TIMESTAMPTZ NOT NULL,
  end_time         TIMESTAMPTZ NOT NULL,
  -- end_time + turnaround buffer; used for overlap checks
  occupied_until   TIMESTAMPTZ NOT NULL,
  status           reservation_status NOT NULL DEFAULT 'pending',
  special_request  VARCHAR(500),
  status_reason    VARCHAR(500),
  idempotency_key  VARCHAR(100),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_time > start_time),
  CHECK (occupied_until >= end_time),
  UNIQUE (customer_id, idempotency_key),

  -- OBJ-05 / NFR-05: two active bookings can never hold the same table
  -- for overlapping intervals. '[)' means 19:00-20:30 and 20:30-22:00 do not overlap.
  CONSTRAINT no_table_overlap EXCLUDE USING gist (
    table_id WITH =,
    tstzrange(start_time, occupied_until, '[)') WITH &&
  ) WHERE (status IN ('confirmed', 'seated'))
);
CREATE INDEX reservations_branch_time_idx ON reservations (branch_id, start_time);
CREATE INDEX reservations_customer_idx    ON reservations (customer_id, start_time DESC);
CREATE INDEX reservations_status_idx      ON reservations (branch_id, status);

CREATE TABLE reservation_status_history (
  id             SERIAL PRIMARY KEY,
  reservation_id INT NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
  from_status    reservation_status,
  to_status      reservation_status NOT NULL,
  actor_id       INT REFERENCES users(id) ON DELETE SET NULL,
  reason         VARCHAR(500),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX rsh_reservation_idx ON reservation_status_history (reservation_id);

-- ---------- Notifications (FR-13) ----------
CREATE TABLE notifications (
  id             SERIAL PRIMARY KEY,
  user_id        INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reservation_id INT REFERENCES reservations(id) ON DELETE CASCADE,
  title          VARCHAR(150) NOT NULL,
  message        TEXT NOT NULL,
  is_read        BOOLEAN NOT NULL DEFAULT FALSE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON notifications (user_id, is_read, created_at DESC);

-- ---------- Audit log (FR-14) ----------
CREATE TABLE audit_events (
  id          SERIAL PRIMARY KEY,
  actor_id    INT REFERENCES users(id) ON DELETE SET NULL,
  action      VARCHAR(80) NOT NULL,
  entity_type VARCHAR(50) NOT NULL,
  entity_id   INT,
  details     JSONB,
  ip_address  VARCHAR(45),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX audit_events_created_idx ON audit_events (created_at DESC);
CREATE INDEX audit_events_entity_idx  ON audit_events (entity_type, entity_id);

-- ---------- updated_at trigger ----------
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER users_updated_at        BEFORE UPDATE ON users        FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER restaurants_updated_at  BEFORE UPDATE ON restaurants  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER branches_updated_at     BEFORE UPDATE ON branches     FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER reservations_updated_at BEFORE UPDATE ON reservations FOR EACH ROW EXECUTE FUNCTION set_updated_at();
