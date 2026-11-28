/// <reference types="@cloudflare/workers-types" />

interface RateLimitEnv {
	D1_DB: D1Database;
}

/**
 * D1-backed fixed-window rate limit.
 *
 * Key: (ip, window_start) where window_start = floor(now / windowSec) bucket.
 * Returns true (allowed) if the request count in the current window is
 * <= limit, after incrementing. Returns false when over the limit.
 */
export async function rateLimit(
	env: RateLimitEnv,
	ip: string,
	limit = 30,
	windowSec = 60,
): Promise<boolean> {
	const bucket = Math.floor(Date.now() / (windowSec * 1000));
	const windowStart = new Date(bucket * windowSec * 1000).toISOString();

	await env.D1_DB.prepare(
		`INSERT INTO rate_limits (ip, window_start, count) VALUES (?, ?, 1)
		 ON CONFLICT (ip, window_start) DO UPDATE SET count = count + 1`,
	)
		.bind(ip, windowStart)
		.run();

	const row = await env.D1_DB.prepare(
		'SELECT count FROM rate_limits WHERE ip = ? AND window_start = ?',
	)
		.bind(ip, windowStart)
		.first<{ count: number }>();

	return (row?.count ?? 0) <= limit;
}
