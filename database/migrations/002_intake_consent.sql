ALTER TABLE intake_requests
  ADD COLUMN privacy_consent INTEGER NOT NULL DEFAULT 0 CHECK (privacy_consent IN (0, 1));

ALTER TABLE intake_requests
  ADD COLUMN consented_at TEXT;

CREATE INDEX IF NOT EXISTS idx_intake_phone ON intake_requests(normalized_phone, reference_no);
