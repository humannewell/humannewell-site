/// <reference types="@cloudflare/workers-types" />

/**
 * Shared env + request helpers for the /api Pages Functions.
 */

export interface Env {
	D1_DB: D1Database;
	TURNSTILE_SECRET?: string;
	NTFY_URL?: string;
	STRIPE_SECRET_KEY?: string;
	STRIPE_WEBHOOK_SECRET?: string;
	WELL_SMTP_USER?: string;
	WELL_SMTP_PASS?: string;
	SITE_ORIGIN?: string;
	DISCORD_PUBLIC_KEY?: string;
	SMTP_HOST?: string;
	SMTP_PORT?: string;
}

/**
 * Client IP from the CF-Connecting-IP header (set by Cloudflare on every request).
 * Falls back to 'unknown' — rate limiting then buckets everyone together, which
 * is the safe direction.
 */
export function getClientIp(request: Request): string {
	return request.headers.get('CF-Connecting-IP') ?? 'unknown';
}
