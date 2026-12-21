BEGIN;
-- Forward-only, additive (specs/modul-cs-pelanggan.md, bagian 5): 4 desks share 2 XRF and 2 water scales. A CS asks
-- for a kind of device; with no unit free they wait in line per kind, first come first served. A unit that comes free
-- is offered to the first in line for a short time (60 seconds, kept in the application); an offer not taken passes to
-- the next. Like reservations, an entry counts while its CS's screen sends a sign of life and the session is open.
CREATE TABLE device_queue_entries (
  id uuid PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('weight', 'water', 'xrf')),
  ticket_id uuid NOT NULL REFERENCES service_sessions(ticket_id),
  item_id uuid NOT NULL REFERENCES service_items(id),
  phase text NOT NULL CHECK (phase IN ('initial', 'validation')),
  cs_id text NOT NULL REFERENCES "user"(id),
  desk_label text,
  created_at timestamptz NOT NULL DEFAULT now(),
  heartbeat_at timestamptz NOT NULL DEFAULT now(),
  offered_device_id uuid REFERENCES inspection_devices(id),
  offered_at timestamptz,
  ended_at timestamptz,
  end_reason text CHECK (end_reason IN ('served', 'left', 'expired', 'missed', 'session_ended')),
  CHECK ((offered_device_id IS NULL) = (offered_at IS NULL)),
  CHECK ((ended_at IS NULL) = (end_reason IS NULL))
);
-- One place in line per CS, and one open offer per device.
CREATE UNIQUE INDEX device_queue_open_cs ON device_queue_entries (cs_id) WHERE ended_at IS NULL;
CREATE UNIQUE INDEX device_queue_open_offer ON device_queue_entries (offered_device_id) WHERE ended_at IS NULL AND offered_device_id IS NOT NULL;
CREATE INDEX device_queue_open_kind ON device_queue_entries (kind, created_at, id) WHERE ended_at IS NULL;
COMMIT;
