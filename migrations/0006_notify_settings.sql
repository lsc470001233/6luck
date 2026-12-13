ALTER TABLE app_settings ADD COLUMN notify_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE app_settings ADD COLUMN notify_type TEXT NOT NULL DEFAULT 'bark';
ALTER TABLE app_settings ADD COLUMN notify_target_enc TEXT NOT NULL DEFAULT '';
ALTER TABLE app_settings ADD COLUMN notify_extra TEXT NOT NULL DEFAULT '';
ALTER TABLE app_settings ADD COLUMN notify_last_issues_json TEXT NOT NULL DEFAULT '{}';
