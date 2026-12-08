BEGIN;
-- Forward-only, additive. The service stage now also moves forward by itself when the CS records the matching
-- activity; the history says whether a change was chosen by the CS or made automatically. Earlier rows were manual.
ALTER TABLE service_stage_events ADD COLUMN source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'auto'));
COMMIT;
