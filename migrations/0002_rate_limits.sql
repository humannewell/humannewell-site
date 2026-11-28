-- 0002_rate_limits.sql — D1-backed fixed-window rate limiting for /api handlers.
-- Keyed by (ip, window_start) where window_start = floor(now / windowSec) bucket.

CREATE TABLE IF NOT EXISTS rate_limits (
	ip TEXT NOT NULL,
	window_start TEXT NOT NULL,
	count INTEGER NOT NULL DEFAULT 1,
	PRIMARY KEY (ip, window_start)
);
