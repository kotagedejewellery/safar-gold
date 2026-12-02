BEGIN;
CREATE TABLE queue_audio_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ticket_id uuid NOT NULL REFERENCES queue_tickets(id),
  service_date date NOT NULL,
  lane text NOT NULL CHECK (lane IN ('lm', 'perhiasan')),
  number integer NOT NULL CHECK (number > 0),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
COMMIT;
