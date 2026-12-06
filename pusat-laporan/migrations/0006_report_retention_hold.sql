-- Add an administrative legal hold for report retention.
-- Default 0 means eligible for automated deletion after the published retention period.
ALTER TABLE reports
  ADD COLUMN retention_hold INTEGER NOT NULL DEFAULT 0
  CHECK (retention_hold IN (0, 1));

CREATE INDEX IF NOT EXISTS idx_reports_retention_status
  ON reports(status, retention_hold, updated_at);
