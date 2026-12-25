BEGIN;
-- Forward-only, additive (owner, 2026-12-24). No existing row changes: every saved version keeps a discount of 0.

-- When the customer buys logam mulia, the CS may give one discount on the whole transaction, in whole thousands of
-- rupiah and with a reason. The prices per keping stay those of Harga acuan; total_rupiah is the amount after the
-- discount (what the customer agrees to, signs for and pays), so the items add up to total_rupiah + discount_rupiah.
ALTER TABLE transaction_versions
  ADD COLUMN discount_rupiah bigint NOT NULL DEFAULT 0 CHECK (discount_rupiah >= 0 AND discount_rupiah % 1000 = 0),
  ADD COLUMN discount_reason text CHECK (discount_reason IS NULL OR char_length(discount_reason) BETWEEN 1 AND 200),
  ADD CONSTRAINT transaction_versions_discount_reason CHECK ((discount_rupiah = 0) = (discount_reason IS NULL)),
  ADD CONSTRAINT transaction_versions_discount_buys CHECK (discount_rupiah = 0 OR intent = 'customer_buys');
COMMIT;
