BEGIN;
-- Forward-only, additive (decision of 16 December 2026): reference prices follow Safar's formula sheet.
-- The admin keeps the formula parameters (each save is a new row; the latest is in force) and publishes from four
-- base prices. A formula publication keeps the inputs, the parameters it used and the full price table beside the
-- public entries, so every published number can be explained later. Earlier publications keep NULL in all three.
CREATE TABLE reference_price_formulas (
  id uuid PRIMARY KEY,
  saved_by text NOT NULL REFERENCES "user"(id),
  saved_at timestamptz NOT NULL DEFAULT now(),
  parameters jsonb NOT NULL CHECK (jsonb_typeof(parameters) = 'object')
);
CREATE INDEX reference_price_formulas_latest ON reference_price_formulas (saved_at DESC, id DESC);

ALTER TABLE reference_price_publications
  ADD COLUMN inputs jsonb CHECK (inputs IS NULL OR jsonb_typeof(inputs) = 'object'),
  ADD COLUMN parameters jsonb CHECK (parameters IS NULL OR jsonb_typeof(parameters) = 'object'),
  ADD COLUMN price_table jsonb CHECK (price_table IS NULL OR jsonb_typeof(price_table) = 'object'),
  ADD CONSTRAINT reference_price_formula_parts CHECK ((inputs IS NULL) = (parameters IS NULL) AND (inputs IS NULL) = (price_table IS NULL));
COMMIT;
