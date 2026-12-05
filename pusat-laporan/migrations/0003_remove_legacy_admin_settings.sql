-- 0003: Remove the unused legacy password-based admin settings table.
-- The active admin identity is stored as a Worker Secret hash, not in D1.
DROP TABLE IF EXISTS admin_settings;
