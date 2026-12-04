CREATE TABLE kiosk_logout_attempts (
  user_id text PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  attempts integer NOT NULL CHECK (attempts > 0),
  window_started_at timestamptz NOT NULL DEFAULT now()
);
