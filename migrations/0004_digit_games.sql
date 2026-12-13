CREATE TABLE IF NOT EXISTS digit_draws (
  lottery_type TEXT NOT NULL,
  issue TEXT NOT NULL,
  draw_date TEXT NOT NULL,
  digits TEXT NOT NULL,
  sales INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'sporttery',
  updated_at TEXT NOT NULL,
  PRIMARY KEY (lottery_type, issue)
);

CREATE INDEX IF NOT EXISTS idx_digit_draws_type_date ON digit_draws(lottery_type, draw_date DESC);

ALTER TABLE app_settings ADD COLUMN digit_sync_enabled INTEGER NOT NULL DEFAULT 1;
ALTER TABLE app_settings ADD COLUMN digit_sync_times TEXT NOT NULL DEFAULT '["21:35","22:05"]';
ALTER TABLE app_settings ADD COLUMN digit_last_auto_sync_slot TEXT NOT NULL DEFAULT '';
ALTER TABLE app_settings ADD COLUMN digit_last_auto_sync_at TEXT NOT NULL DEFAULT '';
ALTER TABLE app_settings ADD COLUMN digit_last_auto_sync_status TEXT NOT NULL DEFAULT '';
