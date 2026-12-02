BEGIN;

CREATE TABLE IF NOT EXISTS queue_counters (
  service_date date NOT NULL,
  lane text NOT NULL CHECK (lane IN ('lm', 'perhiasan')),
  last_number integer NOT NULL CHECK (last_number > 0),
  PRIMARY KEY (service_date, lane)
);

CREATE TABLE IF NOT EXISTS queue_tickets (
  id uuid PRIMARY KEY,
  service_date date NOT NULL,
  lane text NOT NULL CHECK (lane IN ('lm', 'perhiasan')),
  number integer NOT NULL CHECK (number > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (service_date, lane, number)
);

COMMIT;
