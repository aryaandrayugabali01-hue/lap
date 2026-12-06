PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  ticket TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  incident_date TEXT,
  incident_location TEXT,
  description TEXT NOT NULL,
  report_details_json TEXT,
  status TEXT NOT NULL DEFAULT 'Baru',
  ip_address TEXT,
  country TEXT,
  region TEXT,
  city TEXT,
  postal_code TEXT,
  as_organization TEXT,
  asn INTEGER,
  timezone TEXT,
  user_agent TEXT,
  device_type TEXT,
  device_brand TEXT,
  device_model TEXT,
  os_name TEXT,
  browser_name TEXT,
  device_platform TEXT,
  device_platform_version TEXT,
  device_source TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  consent_version TEXT,
  consent_at TEXT,
  retention_hold INTEGER NOT NULL DEFAULT 0 CHECK (retention_hold IN (0,1))
);

CREATE INDEX IF NOT EXISTS idx_reports_created_at ON reports(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status);
CREATE INDEX IF NOT EXISTS idx_reports_ticket ON reports(ticket);
CREATE INDEX IF NOT EXISTS idx_reports_retention_status ON reports(status, retention_hold, updated_at);

CREATE TABLE IF NOT EXISTS report_attachments (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL,
  original_name TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  file_data BLOB NOT NULL,
  document_type TEXT NOT NULL DEFAULT 'evidence',
  transaction_index INTEGER,
  created_at TEXT NOT NULL,
  FOREIGN KEY(report_id) REFERENCES reports(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_attachments_report ON report_attachments(report_id);

CREATE TABLE IF NOT EXISTS report_status_history (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL,
  status TEXT NOT NULL,
  note TEXT,
  actor TEXT NOT NULL DEFAULT 'system',
  created_at TEXT NOT NULL,
  FOREIGN KEY(report_id) REFERENCES reports(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_status_history_report ON report_status_history(report_id, created_at);

CREATE TABLE IF NOT EXISTS report_responses (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL,
  message TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT 'admin',
  created_at TEXT NOT NULL,
  FOREIGN KEY(report_id) REFERENCES reports(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_responses_report ON report_responses(report_id, created_at);

CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash TEXT PRIMARY KEY,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_expiry ON admin_sessions(expires_at);

CREATE TABLE IF NOT EXISTS admin_login_attempts (
  ip_hash TEXT PRIMARY KEY,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  window_started_at TEXT NOT NULL,
  blocked_until TEXT
);

CREATE TABLE IF NOT EXISTS report_submission_attempts (
  ip_hash TEXT PRIMARY KEY,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  window_started_at TEXT NOT NULL,
  blocked_until TEXT
);
CREATE INDEX IF NOT EXISTS idx_report_submission_attempts_window
  ON report_submission_attempts(window_started_at);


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
