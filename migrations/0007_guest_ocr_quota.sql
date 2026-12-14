ALTER TABLE app_settings ADD COLUMN guest_ocr_daily_limit INTEGER NOT NULL DEFAULT 3;

CREATE TABLE IF NOT EXISTS ocr_rate_limits (
  ip_hash TEXT NOT NULL,
  day_key TEXT NOT NULL,
  used_count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (ip_hash, day_key)
);

CREATE INDEX IF NOT EXISTS idx_ocr_rate_limits_day ON ocr_rate_limits(day_key);
