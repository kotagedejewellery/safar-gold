BEGIN;
-- Forward-only, additive. The salutation the CS chose for the akad ("Bapak", "Ibu" or "Bapak/Ibu"), kept with the
-- request so the akad shown, read and signed fills {sapaan} the same way. Empty for requests sent before it existed.
ALTER TABLE sale_agreement_requests ADD COLUMN salutation text CHECK (salutation IN ('Bapak/Ibu', 'Bapak', 'Ibu'));
COMMIT;
