CREATE TABLE IF NOT EXISTS draws (
  issue TEXT PRIMARY KEY,
  draw_date TEXT NOT NULL,
  red_balls TEXT NOT NULL,
  blue_ball INTEGER NOT NULL,
  prize1_count INTEGER NOT NULL DEFAULT 0,
  prize1_amount INTEGER NOT NULL DEFAULT 0,
  prize2_count INTEGER NOT NULL DEFAULT 0,
  prize2_amount INTEGER NOT NULL DEFAULT 0,
  prize3_count INTEGER NOT NULL DEFAULT 0,
  sales INTEGER NOT NULL DEFAULT 0,
  pool_money INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'cwl',
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_draws_date ON draws(draw_date DESC);

CREATE TABLE IF NOT EXISTS app_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  ocr_priority TEXT NOT NULL DEFAULT 'workers_ai_first',
  workers_ai_model TEXT NOT NULL DEFAULT '@cf/meta/llama-3.2-11b-vision-instruct',
  external_api_base_url TEXT NOT NULL DEFAULT '',
  external_api_key_enc TEXT NOT NULL DEFAULT '',
  external_api_model TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);
