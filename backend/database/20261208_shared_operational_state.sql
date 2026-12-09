BEGIN;

CREATE TABLE IF NOT EXISTS market_upload_previews (
  id UUID PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL,
  payload JSONB NOT NULL
);
CREATE INDEX IF NOT EXISTS market_upload_preview_expiry_idx ON market_upload_previews (expires_at);

CREATE TABLE IF NOT EXISTS auth_rate_limits (
  key TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL CHECK (attempts > 0),
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_rate_limit_expiry_idx ON auth_rate_limits (expires_at);

COMMIT;
