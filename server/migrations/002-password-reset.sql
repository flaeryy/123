BEGIN;
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  account_id integer PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  token_hash varchar(64) NOT NULL UNIQUE,
  expires_at timestamp NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
);
COMMIT;
