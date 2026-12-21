BEGIN;
-- Forward-only, additive (specs/modul-cs-pelanggan.md, Tahap B). No existing row changes.

-- One purity per item per phase, typed by the CS below the checklist: "Estimasi kadar awal" (initial) and "Kadar final"
-- (validation). Like inspection notes, only ever added; the newest per item and phase counts. Older sessions keep the
-- purity of their XRF notes, which is still read when an item has none here.
CREATE TABLE item_purity_assessments (
  id uuid PRIMARY KEY,
  item_id uuid NOT NULL REFERENCES service_items(id),
  actor_id text NOT NULL REFERENCES "user"(id),
  phase text NOT NULL CHECK (phase IN ('initial', 'validation')),
  purity_percent numeric(5, 2) NOT NULL CHECK (purity_percent >= 0 AND purity_percent <= 100),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX item_purity_assessments_item_order ON item_purity_assessments (item_id, phase, created_at, id);

-- A ticked check is a result of its own: the internal CS note becomes optional. The new rule is weaker than the one it
-- replaces, so every saved note still meets it.
ALTER TABLE inspection_notes ADD CONSTRAINT inspection_note_length CHECK (char_length(note) <= 1000);
ALTER TABLE inspection_notes DROP CONSTRAINT inspection_note_or_result;

-- The Harga acuan publication a session's prices are taken from, fixed when its first purity is saved so a new
-- publication mid-service does not move the price; the CS may move it to the newest one on purpose. Empty for
-- older sessions and until then.
ALTER TABLE service_sessions ADD COLUMN price_publication_id uuid REFERENCES reference_price_publications(id);

-- A version priced from Harga acuan names the publication; each item keeps the price the formula gave and, when the CS
-- agreed a different amount, the reason. Every new version also keeps the weight and purity its amounts rest on (the
-- final ones, otherwise the first check's), so the purity typed per item travels with it. Older versions stay
-- 'manual' with these empty and keep reading their inspection snapshot.
ALTER TABLE transaction_versions DROP CONSTRAINT transaction_versions_amount_source_check;
ALTER TABLE transaction_versions ADD CONSTRAINT transaction_versions_amount_source_check CHECK (amount_source IN ('manual', 'formula'));
ALTER TABLE transaction_versions ADD COLUMN price_publication_id uuid REFERENCES reference_price_publications(id);
ALTER TABLE transaction_version_items
  ADD COLUMN weight_grams numeric CHECK (weight_grams > 0 AND weight_grams < 'Infinity'::numeric),
  ADD COLUMN purity_percent numeric(5, 2) CHECK (purity_percent >= 0 AND purity_percent <= 100),
  ADD COLUMN price_key text CHECK (char_length(price_key) BETWEEN 1 AND 60),
  ADD COLUMN price_label text CHECK (char_length(price_label) BETWEEN 1 AND 100),
  ADD COLUMN per_gram_rupiah bigint CHECK (per_gram_rupiah > 0),
  ADD COLUMN formula_rupiah bigint CHECK (formula_rupiah > 0),
  ADD COLUMN price_note text CHECK (char_length(btrim(price_note)) BETWEEN 1 AND 200),
  ADD CONSTRAINT transaction_version_items_formula CHECK ((formula_rupiah IS NULL) = (price_key IS NULL) AND (formula_rupiah IS NULL) = (per_gram_rupiah IS NULL)
    AND (formula_rupiah IS NULL) = (price_label IS NULL)),
  ADD CONSTRAINT transaction_version_items_override_reason CHECK (formula_rupiah IS NULL OR amount_rupiah = formula_rupiah OR price_note IS NOT NULL);
COMMIT;
