-- 0001_init.sql — full initial schema for the humannewell API (D1).
-- Tables: contacts, subscribers, newsletter_tokens, intake_submissions,
-- donations. Rate limiting lives in 0002_rate_limits.sql.
-- ids: AUTOINCREMENT | created_at: UTC datetime default.
-- Contacts — /api/contact submissions.

CREATE TABLE IF NOT EXISTS contacts (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	name TEXT NOT NULL,
	email TEXT NOT NULL,
	message TEXT NOT NULL,
	created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Subscribers — /api/newsletter signups (verified via emailed token link).

CREATE TABLE IF NOT EXISTS subscribers (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	email TEXT UNIQUE NOT NULL,
	verified INTEGER NOT NULL DEFAULT 0,
	created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- One-time confirm tokens; superseded tokens are deleted on re-subscribe.

CREATE TABLE IF NOT EXISTS newsletter_tokens (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	subscriber_id INTEGER NOT NULL,
	token TEXT UNIQUE NOT NULL,
	expires_at TEXT NOT NULL,
	created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Intake — /api/intake project submissions (org/funding/links optional).

CREATE TABLE IF NOT EXISTS intake_submissions (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	name TEXT NOT NULL,
	email TEXT NOT NULL,
	org TEXT,
	category TEXT NOT NULL,
	summary TEXT NOT NULL,
	funding_amount TEXT,
	links TEXT,
	created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Donations — Stripe checkout records (upserted by /api/stripe/webhook).

CREATE TABLE IF NOT EXISTS donations (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	stripe_session_id TEXT UNIQUE NOT NULL,
	stripe_payment_intent TEXT,
	email TEXT,
	amount INTEGER NOT NULL,
	currency TEXT NOT NULL DEFAULT 'usd',
	recurring INTEGER NOT NULL DEFAULT 0,
	status TEXT NOT NULL,
	created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
