-- Lakeside Escapes KE — database schema (SQLite 3, WAL mode)
-- Portable to PostgreSQL: swap INTEGER PRIMARY KEY AUTOINCREMENT -> BIGSERIAL,
-- TEXT dates -> DATE/TIMESTAMPTZ, and the JSON text columns -> JSONB.
--
-- Conventions
--   * Money is stored as whole Kenya Shillings (INTEGER). Never floats.
--   * Stay dates are 'YYYY-MM-DD' strings. check_out is the departure day and is NOT occupied.
--   * Timestamps are ISO-8601 UTC strings.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS hosts (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  name           TEXT    NOT NULL,
  email          TEXT    UNIQUE,
  phone          TEXT    NOT NULL,
  password_hash  TEXT,                       -- scrypt$salt$hash ; NULL = seeded host without login
  avatar         TEXT,
  bio            TEXT,
  is_superhost   INTEGER NOT NULL DEFAULT 0,
  years_hosting  INTEGER NOT NULL DEFAULT 0,
  response_time  TEXT    NOT NULL DEFAULT 'Within 1 hour',
  created_at     TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS properties (
  id                  TEXT PRIMARY KEY,       -- slug, e.g. 'naivasha-01' (used in shareable URLs)
  host_id             INTEGER NOT NULL REFERENCES hosts(id) ON DELETE RESTRICT,
  title               TEXT    NOT NULL,
  subtitle            TEXT    NOT NULL DEFAULT '',
  zone                TEXT    NOT NULL,
  exact_location      TEXT    NOT NULL DEFAULT '',
  distance_info       TEXT    NOT NULL DEFAULT '',
  category            TEXT    NOT NULL,
  tags                TEXT    NOT NULL DEFAULT '[]',   -- JSON array
  price_kes           INTEGER NOT NULL CHECK (price_kes > 0),
  compare_price_kes   INTEGER NOT NULL CHECK (compare_price_kes > 0),
  max_guests          INTEGER NOT NULL CHECK (max_guests > 0),
  bedrooms            INTEGER NOT NULL,
  beds                INTEGER NOT NULL,
  baths               REAL    NOT NULL,
  min_nights          INTEGER NOT NULL DEFAULT 1,
  -- Historic rating/count carried over from the original dataset; live reviews are blended in at read time.
  base_rating         REAL    NOT NULL DEFAULT 0,
  base_reviews_count  INTEGER NOT NULL DEFAULT 0,
  coord_x             REAL    NOT NULL DEFAULT 50,     -- legacy (old drawn map); unused
  coord_y             REAL    NOT NULL DEFAULT 50,
  lat                 REAL,                    -- real map position (WGS84)
  lng                 REAL,
  description         TEXT    NOT NULL DEFAULT '',
  is_direct_host      INTEGER NOT NULL DEFAULT 1,
  is_guest_favorite   INTEGER NOT NULL DEFAULT 0,
  best_value          INTEGER NOT NULL DEFAULT 0,
  price_drop          INTEGER NOT NULL DEFAULT 0,
  -- 'pending' = awaiting admin approval, 'active' = public, 'hidden' = host/admin disabled
  status              TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','hidden')),
  created_at          TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_properties_status_zone ON properties(status, zone);
CREATE INDEX IF NOT EXISTS idx_properties_host        ON properties(host_id);

CREATE TABLE IF NOT EXISTS property_images (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  property_id  TEXT    NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  url          TEXT    NOT NULL,
  position     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_images_property ON property_images(property_id, position);

CREATE TABLE IF NOT EXISTS amenities (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  property_id  TEXT    NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  name         TEXT    NOT NULL,
  icon         TEXT    NOT NULL DEFAULT 'check',
  category     TEXT    NOT NULL DEFAULT 'Features'
);
CREATE INDEX IF NOT EXISTS idx_amenities_property ON amenities(property_id);

-- Bookable extras. Prices live on the server so a tampered client can never change a total.
CREATE TABLE IF NOT EXISTS addons (
  id           TEXT PRIMARY KEY,
  name         TEXT    NOT NULL,
  price_kes    INTEGER NOT NULL CHECK (price_kes >= 0),
  unit         TEXT    NOT NULL CHECK (unit IN ('per day','per person','per group','one-way')),
  description  TEXT    NOT NULL DEFAULT '',
  active       INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS bookings (
  ref                 TEXT PRIMARY KEY,        -- e.g. VSH-4F7K2Q
  property_id         TEXT    NOT NULL REFERENCES properties(id),
  check_in            TEXT    NOT NULL,
  check_out           TEXT    NOT NULL,
  nights              INTEGER NOT NULL CHECK (nights > 0),
  guests              INTEGER NOT NULL CHECK (guests > 0),
  guest_name          TEXT    NOT NULL,
  guest_phone         TEXT    NOT NULL,         -- 2547XXXXXXXX
  guest_email         TEXT,
  note                TEXT,
  addons              TEXT    NOT NULL DEFAULT '[]',  -- JSON array of addon ids
  accommodation_kes   INTEGER NOT NULL,
  addons_kes          INTEGER NOT NULL,
  cleaning_kes        INTEGER NOT NULL,
  service_fee_kes     INTEGER NOT NULL,
  total_kes           INTEGER NOT NULL,
  payment_plan        TEXT    NOT NULL DEFAULT 'full' CHECK (payment_plan IN ('full','deposit')),
  due_now_kes         INTEGER NOT NULL,         -- charged via STK push
  balance_kes         INTEGER NOT NULL DEFAULT 0, -- payable to host on arrival
  payment_method      TEXT    NOT NULL DEFAULT 'mpesa' CHECK (payment_method IN ('mpesa')),
  -- pending_payment holds the dates for hold_expires_at, then becomes 'expired'
  status              TEXT    NOT NULL DEFAULT 'pending_payment'
                      CHECK (status IN ('pending_payment','confirmed','cancelled','expired')),
  hold_expires_at     TEXT,
  created_at          TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (check_out > check_in)
);
CREATE INDEX IF NOT EXISTS idx_bookings_property_dates ON bookings(property_id, check_in, check_out);
CREATE INDEX IF NOT EXISTS idx_bookings_status         ON bookings(status, hold_expires_at);

CREATE TABLE IF NOT EXISTS payments (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_ref           TEXT    NOT NULL REFERENCES bookings(ref) ON DELETE CASCADE,
  provider              TEXT    NOT NULL DEFAULT 'mpesa',
  amount_kes            INTEGER NOT NULL,
  phone                 TEXT    NOT NULL,
  merchant_request_id   TEXT,
  checkout_request_id   TEXT    UNIQUE,
  mpesa_receipt         TEXT    UNIQUE,         -- UNIQUE => a receipt can never be applied twice
  status                TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','success','failed')),
  result_code           INTEGER,
  result_desc           TEXT,
  raw_callback          TEXT,
  created_at            TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at            TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_payments_booking ON payments(booking_ref);

-- Dates a host blocks manually (maintenance, owner use, bookings taken offline).
CREATE TABLE IF NOT EXISTS blocked_dates (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  property_id  TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  start_date   TEXT NOT NULL,
  end_date     TEXT NOT NULL,                  -- exclusive, same rule as check_out
  reason       TEXT,
  CHECK (end_date > start_date)
);
CREATE INDEX IF NOT EXISTS idx_blocked_property ON blocked_dates(property_id, start_date, end_date);

-- One review per completed/confirmed booking, so reviews can't be faked.
CREATE TABLE IF NOT EXISTS reviews (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  property_id  TEXT    NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  booking_ref  TEXT    UNIQUE REFERENCES bookings(ref),   -- NULL for seeded/legacy reviews
  author       TEXT    NOT NULL,
  location     TEXT    NOT NULL DEFAULT '',
  rating       INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  text         TEXT    NOT NULL,
  display_date TEXT    NOT NULL,
  created_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_reviews_property ON reviews(property_id);

-- Guest enquiries ("Ask the host") — lead capture even when no booking happens.
CREATE TABLE IF NOT EXISTS inquiries (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  property_id  TEXT REFERENCES properties(id) ON DELETE SET NULL,
  name         TEXT NOT NULL,
  phone        TEXT NOT NULL,
  message      TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Other platforms' calendars (Airbnb, Booking.com, Vrbo...) imported as blocked dates, so a stay
-- can't be double-booked. Imported rows live in blocked_dates with reason = 'ical:<feed id>'.
CREATE TABLE IF NOT EXISTS ical_feeds (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  property_id    TEXT    NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  label          TEXT    NOT NULL,
  url            TEXT    NOT NULL,
  last_synced_at TEXT,
  last_error     TEXT,
  event_count    INTEGER NOT NULL DEFAULT 0,
  conflicts      INTEGER NOT NULL DEFAULT 0,   -- imported events overlapping one of OUR confirmed bookings
  created_at     TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (property_id, url)
);

-- Seasonal price rules set by the operator: +/- % on the nightly rate for every night in the range
-- (start_date and end_date are both included). Scope: one stay, one zone, or everything.
CREATE TABLE IF NOT EXISTS season_rules (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT    NOT NULL,
  start_date   TEXT    NOT NULL,
  end_date     TEXT    NOT NULL,
  pct          INTEGER NOT NULL CHECK (pct BETWEEN -90 AND 300 AND pct != 0),
  zone         TEXT,
  property_id  TEXT REFERENCES properties(id) ON DELETE CASCADE,
  active       INTEGER NOT NULL DEFAULT 1,
  created_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (end_date >= start_date)
);
CREATE INDEX IF NOT EXISTS idx_season_dates ON season_rules(active, start_date, end_date);

-- Who changed which fee, price or season, and from what to what.
CREATE TABLE IF NOT EXISTS settings_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  ts         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  area       TEXT NOT NULL,       -- 'fee' | 'addon' | 'season'
  item       TEXT NOT NULL,
  old_value  TEXT,
  new_value  TEXT
);

-- Anonymous site usage: what people search for. No names, phone numbers or IP addresses are stored;
-- `sid` is a random id generated in the visitor's browser tab. Rows older than 400 days are purged.
CREATE TABLE IF NOT EXISTS search_events (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  ts           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  type         TEXT NOT NULL CHECK (type IN ('search','view','whatsapp')),
  sid          TEXT NOT NULL,
  zone         TEXT,
  category     TEXT,
  q            TEXT,
  guests       INTEGER,
  nights       INTEGER,
  results      INTEGER,
  property_id  TEXT
);
CREATE INDEX IF NOT EXISTS idx_events_type_ts ON search_events(type, ts);

CREATE TABLE IF NOT EXISTS settings (
  key    TEXT PRIMARY KEY,
  value  TEXT NOT NULL
);
INSERT OR IGNORE INTO settings(key, value) VALUES
  ('fx_kes_per_usd', '129'),
  ('deposit_percent', '30'),
  ('hold_minutes', '10'),
  ('service_fee_pct', '8'),          -- guest service fee on stays by non-direct hosts
  ('cleaning_small_kes', '1500'),
  ('cleaning_large_kes', '3500'),
  ('cleaning_large_bedrooms', '4');  -- stays with at least this many bedrooms pay the large cleaning fee
