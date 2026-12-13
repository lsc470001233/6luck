CREATE TABLE IF NOT EXISTS ext_draws (
  lottery_type TEXT NOT NULL,
  issue TEXT NOT NULL,
  draw_date TEXT NOT NULL,
  numbers_json TEXT NOT NULL,
  prizes_json TEXT NOT NULL DEFAULT '{}',
  sales INTEGER NOT NULL DEFAULT 0,
  pool_money INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT '500',
  updated_at TEXT NOT NULL,
  PRIMARY KEY (lottery_type, issue)
);

CREATE INDEX IF NOT EXISTS idx_ext_draws_type_date ON ext_draws(lottery_type, draw_date DESC);
