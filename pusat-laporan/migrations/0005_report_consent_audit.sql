-- Record the policy version and UTC timestamp acknowledged by each reporter.
-- Apply once to an existing production database; fresh databases use worker/schema.sql.
ALTER TABLE reports ADD COLUMN consent_version TEXT;
ALTER TABLE reports ADD COLUMN consent_at TEXT;
