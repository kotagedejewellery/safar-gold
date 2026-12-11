-- Shared inspection devices (digital scale, water scale, XRF) and the CS reservations that take turns on them.
-- Adds tables only; no existing data changes.

CREATE TABLE inspection_devices (
  id uuid PRIMARY KEY,
  label text NOT NULL CHECK (char_length(btrim(label)) BETWEEN 1 AND 60),
  kind text NOT NULL CHECK (kind IN ('weight', 'water', 'xrf')),
  -- Camera server on the store's mini PC and the go2rtc stream name; both empty when the device has no camera.
  camera_url text CHECK (char_length(camera_url) <= 200),
  camera_stream text CHECK (camera_stream ~ '^[A-Za-z0-9_-]{1,40}$'),
  active boolean NOT NULL DEFAULT true,
  created_by text NOT NULL REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((camera_url IS NULL) = (camera_stream IS NULL))
);
CREATE UNIQUE INDEX inspection_devices_label ON inspection_devices (lower(btrim(label)));

-- A reservation counts as active while it is not released, its CS sent a sign of life in the last two minutes, and
-- its session is still open and owned by that CS; the application checks this when it reads or claims a device.
CREATE TABLE device_reservations (
  id uuid PRIMARY KEY,
  device_id uuid NOT NULL REFERENCES inspection_devices(id),
  ticket_id uuid NOT NULL REFERENCES service_sessions(ticket_id),
  item_id uuid NOT NULL REFERENCES service_items(id),
  phase text NOT NULL CHECK (phase IN ('initial', 'validation')),
  cs_id text NOT NULL REFERENCES "user"(id),
  desk_label text,
  camera text NOT NULL CHECK (camera IN ('off', 'checking', 'ready', 'none')),
  no_camera_reason text CHECK (no_camera_reason IN ('camera_down', 'network', 'other')),
  no_camera_note text CHECK (char_length(no_camera_note) <= 200),
  started_at timestamptz NOT NULL DEFAULT now(),
  heartbeat_at timestamptz NOT NULL DEFAULT now(),
  released_at timestamptz,
  release_reason text CHECK (release_reason IN ('recorded', 'released', 'expired', 'session_ended', 'admin')),
  released_by text REFERENCES "user"(id),
  release_note text CHECK (char_length(release_note) <= 200),
  CHECK ((camera = 'none') = (no_camera_reason IS NOT NULL)),
  CHECK ((released_at IS NULL) = (release_reason IS NULL)),
  CHECK (release_reason IS DISTINCT FROM 'admin' OR (released_by IS NOT NULL AND char_length(btrim(release_note)) > 0))
);
-- One open reservation per device and per CS.
CREATE UNIQUE INDEX device_reservations_open_device ON device_reservations (device_id) WHERE released_at IS NULL;
CREATE UNIQUE INDEX device_reservations_open_cs ON device_reservations (cs_id) WHERE released_at IS NULL;
CREATE INDEX device_reservations_ticket ON device_reservations (ticket_id) WHERE released_at IS NULL;
