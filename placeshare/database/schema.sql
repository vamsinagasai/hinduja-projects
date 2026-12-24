-- PlaceShare schema (SQLite).
-- Days are local dates ("2026-01-31") and hours are whole local hours (9 means
-- 9:00 to 10:00), both in Asia/Kolkata, which has no daylight saving time.

CREATE TABLE users (
  id            INTEGER PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL
);

CREATE TABLE spaces (
  id     INTEGER PRIMARY KEY,
  slug   TEXT NOT NULL UNIQUE,
  name   TEXT NOT NULL,
  about  TEXT NOT NULL,
  opens  INTEGER NOT NULL,
  closes INTEGER NOT NULL,
  CHECK (opens >= 0 AND opens < closes AND closes <= 24)
);

-- x and y are the middle of the desk on a 720 by 520 floor plan.
CREATE TABLE desks (
  id       INTEGER PRIMARY KEY,
  space_id INTEGER NOT NULL REFERENCES spaces (id),
  label    TEXT NOT NULL,
  perk     TEXT NOT NULL,
  x        INTEGER NOT NULL,
  y        INTEGER NOT NULL,
  UNIQUE (space_id, label)
);

-- What a person sees as "a booking". Cancelled ones stay as history.
CREATE TABLE bookings (
  id           INTEGER PRIMARY KEY,
  code         TEXT NOT NULL UNIQUE,
  user_id      INTEGER NOT NULL REFERENCES users (id),
  desk_id      INTEGER NOT NULL REFERENCES desks (id),
  day          TEXT NOT NULL,
  start_hour   INTEGER NOT NULL,
  end_hour     INTEGER NOT NULL,
  created_at   TEXT NOT NULL,
  cancelled_at TEXT,
  CHECK (start_hour < end_hour)
);
CREATE INDEX bookings_by_user ON bookings (user_id, day);

-- What makes double booking impossible: one row for each hour a desk is held.
-- The primary key allows one holder per desk and hour. The unique constraint
-- allows one desk per person and hour. Cancelling deletes these rows.
CREATE TABLE booking_hours (
  desk_id    INTEGER NOT NULL REFERENCES desks (id),
  day        TEXT NOT NULL,
  hour       INTEGER NOT NULL CHECK (hour BETWEEN 0 AND 23),
  user_id    INTEGER NOT NULL REFERENCES users (id),
  booking_id INTEGER NOT NULL REFERENCES bookings (id) ON DELETE CASCADE,
  PRIMARY KEY (desk_id, day, hour),
  UNIQUE (user_id, day, hour)
) WITHOUT ROWID;
CREATE INDEX booking_hours_by_booking ON booking_hours (booking_id);

CREATE TABLE sign_in_attempts (
  id           INTEGER PRIMARY KEY,
  email        TEXT NOT NULL COLLATE NOCASE,
  ip           TEXT NOT NULL,
  attempted_at INTEGER NOT NULL
);
CREATE INDEX sign_in_attempts_by_ip ON sign_in_attempts (ip, attempted_at);
