-- Record administrative decisions to hold or release report retention.
CREATE TABLE IF NOT EXISTS report_retention_events (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL,
  retention_hold INTEGER NOT NULL CHECK (retention_hold IN (0,1)),
  reason TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT 'admin',
  created_at TEXT NOT NULL,
  FOREIGN KEY(report_id) REFERENCES reports(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_report_retention_events_report
  ON report_retention_events(report_id, created_at);
