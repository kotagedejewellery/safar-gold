-- Automatic queue assignment (owner, 2026-12-25): a CS who is ready gets the next number by itself.
-- accepting: the CS takes numbers (false: "Jeda"). ready_at: free since this moment, or a moment ahead right after a
-- service ends; it counts only on its own service day (WIB). seen_at: the CS dashboard was last open.
BEGIN;
CREATE TABLE cs_queue_availability (
	user_id text PRIMARY KEY REFERENCES "user"(id),
	accepting boolean NOT NULL DEFAULT false,
	ready_at timestamptz NOT NULL DEFAULT now(),
	seen_at timestamptz NOT NULL DEFAULT now()
);
-- Calls the system made for a ready CS, told apart from calls the CS pressed.
ALTER TABLE queue_call_events ADD COLUMN automatic boolean NOT NULL DEFAULT false;
COMMIT;
