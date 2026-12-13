CREATE TABLE IF NOT EXISTS dlt_draws (
  issue TEXT PRIMARY KEY,
  draw_date TEXT NOT NULL,
  front_balls TEXT NOT NULL,
  back_balls TEXT NOT NULL,
  prize1_count INTEGER NOT NULL DEFAULT 0,
  prize1_amount INTEGER NOT NULL DEFAULT 0,
  prize1_add_count INTEGER NOT NULL DEFAULT 0,
  prize1_add_amount INTEGER NOT NULL DEFAULT 0,
  prize2_count INTEGER NOT NULL DEFAULT 0,
  prize2_amount INTEGER NOT NULL DEFAULT 0,
  prize2_add_count INTEGER NOT NULL DEFAULT 0,
  prize2_add_amount INTEGER NOT NULL DEFAULT 0,
  fixed_prizes_json TEXT NOT NULL DEFAULT '{}',
  sales INTEGER NOT NULL DEFAULT 0,
  pool_money INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'sporttery',
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_dlt_draws_date ON dlt_draws(draw_date DESC);

ALTER TABLE app_settings ADD COLUMN dlt_sync_enabled INTEGER NOT NULL DEFAULT 1;
ALTER TABLE app_settings ADD COLUMN dlt_sync_source_priority TEXT NOT NULL DEFAULT 'sporttery_first';
ALTER TABLE app_settings ADD COLUMN dlt_sync_sporttery_url TEXT NOT NULL DEFAULT '';
ALTER TABLE app_settings ADD COLUMN dlt_sync_backup500_url TEXT NOT NULL DEFAULT '';
ALTER TABLE app_settings ADD COLUMN dlt_sync_custom_url TEXT NOT NULL DEFAULT '';
ALTER TABLE app_settings ADD COLUMN dlt_sync_days TEXT NOT NULL DEFAULT '[1,3,6]';
ALTER TABLE app_settings ADD COLUMN dlt_sync_times TEXT NOT NULL DEFAULT '["21:45","22:15","22:45"]';
ALTER TABLE app_settings ADD COLUMN dlt_last_auto_sync_slot TEXT NOT NULL DEFAULT '';
ALTER TABLE app_settings ADD COLUMN dlt_last_auto_sync_at TEXT NOT NULL DEFAULT '';
ALTER TABLE app_settings ADD COLUMN dlt_last_auto_sync_status TEXT NOT NULL DEFAULT '';
