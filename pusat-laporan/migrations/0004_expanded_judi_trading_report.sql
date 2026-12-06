-- Expand structured Judi & Trading report fields and classify uploaded documents.
ALTER TABLE reports ADD COLUMN report_details_json TEXT;
ALTER TABLE report_attachments ADD COLUMN document_type TEXT NOT NULL DEFAULT 'evidence';
ALTER TABLE report_attachments ADD COLUMN transaction_index INTEGER;
