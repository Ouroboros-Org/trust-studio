BEGIN;
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE TABLE IF NOT EXISTS studio_sessions (
  token_hash text PRIMARY KEY, key_hash text NOT NULL, expires timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS studio_sessions_expiry ON studio_sessions(expires);
CREATE TABLE IF NOT EXISTS studio_bookings (
  studio text NOT NULL, id uuid NOT NULL, revision integer NOT NULL DEFAULT 1,
  day date NOT NULL, period int4range NOT NULL,
  details jsonb NOT NULL, preview text,
  PRIMARY KEY (studio,id),
  EXCLUDE USING gist (studio WITH =, day WITH =, period WITH &&)
);
COMMIT;
