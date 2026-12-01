-- 0003_applications.sql — volunteer / founding-council applications from /careers.

CREATE TABLE IF NOT EXISTS applications (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	role TEXT NOT NULL,
	name TEXT NOT NULL,
	email TEXT NOT NULL,
	links TEXT,
	why TEXT NOT NULL,
	created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
