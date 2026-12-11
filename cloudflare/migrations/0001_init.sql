-- Cloudflare D1 schema for optional API response caching and historical snapshot storage

CREATE TABLE IF NOT EXISTS api_cache (
  cache_key TEXT PRIMARY KEY,
  status INTEGER NOT NULL,
  content_type TEXT NOT NULL,
  headers_json TEXT NOT NULL,
  body TEXT NOT NULL,
  cached_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_api_cache_cached_at ON api_cache (cached_at);

CREATE TABLE IF NOT EXISTS stat_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  captured_at TEXT NOT NULL,
  outlet_code TEXT NOT NULL,
  article_count INTEGER NOT NULL,
  body_count INTEGER NOT NULL,
  score_count INTEGER NOT NULL,
  story_count INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_stat_snapshots_captured_at ON stat_snapshots (captured_at);
