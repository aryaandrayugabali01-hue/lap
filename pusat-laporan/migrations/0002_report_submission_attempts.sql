-- 0002: Per-IP submission throttling for public report intake.
CREATE TABLE IF NOT EXISTS report_submission_attempts (
  ip_hash TEXT PRIMARY KEY,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  window_started_at TEXT NOT NULL,
  blocked_until TEXT
);
CREATE INDEX IF NOT EXISTS idx_report_submission_attempts_window
  ON report_submission_attempts(window_started_at);
