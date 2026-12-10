-- Run once before starting the updated backend. Existing ratings of 0 become 1.
BEGIN;
UPDATE users SET rating = 1 WHERE rating < 1;
UPDATE games SET min_rating = 1 WHERE min_rating < 1;
ALTER TABLE users ALTER COLUMN rating SET DEFAULT 1;
ALTER TABLE games ALTER COLUMN min_rating SET DEFAULT 1;
COMMIT;
