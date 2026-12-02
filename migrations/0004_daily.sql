-- 0004_daily.sql — /daily "guess the bin" per-user streaks + leaderboard.

CREATE TABLE IF NOT EXISTS daily_scores (
	user_id TEXT PRIMARY KEY,
	username TEXT NOT NULL,
	current_streak INTEGER NOT NULL DEFAULT 0,
	best_streak INTEGER NOT NULL DEFAULT 0,
	guess_total INTEGER NOT NULL DEFAULT 0,
	correct_total INTEGER NOT NULL DEFAULT 0,
	last_day TEXT NOT NULL DEFAULT ''
);
