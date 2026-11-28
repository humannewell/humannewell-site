import { newsletterSchema } from '../../src/lib/schemas';
import { getClientIp, type Env } from './_lib/env';
import { fail, ok } from './_lib/respond';
import { rateLimit } from './_lib/ratelimit';
import { notifyNtfy } from './_lib/notify';
import { verifyTurnstile } from './_lib/turnstile';

interface SubscriberRow {
	id: number;
	verified: number;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
	const ip = getClientIp(request);

	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return fail('invalid', 'Invalid JSON body.', 400);
	}

	const parsed = newsletterSchema.safeParse(body);
	if (!parsed.success) {
		return fail('invalid', parsed.error.issues[0]?.message ?? 'Invalid input.', 400);
	}

	const turnstileToken =
		typeof body === 'object' && body !== null && typeof (body as Record<string, unknown>)['cf-turnstile-response'] === 'string'
			? ((body as Record<string, unknown>)['cf-turnstile-response'] as string)
			: '';
	if (!(await verifyTurnstile(turnstileToken, env.TURNSTILE_SECRET, ip))) {
		return fail('invalid', 'Verification failed.', 400);
	}

	let allowed: boolean;
	try {
		allowed = await rateLimit(env, ip);
	} catch (err) {
		console.error('newsletter rate limit failed', err);
		return fail('invalid', 'Something broke on our end.', 500);
	}
	if (!allowed) {
		return fail('rate_limited', 'Slow down a touch.', 429);
	}

	const { email } = parsed.data;
	const token = crypto.randomUUID();
	const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

	try {
		const existing = await env.D1_DB.prepare('SELECT id, verified FROM subscribers WHERE email = ?')
			.bind(email)
			.first<SubscriberRow>();

		if (existing?.verified) {
			return fail('duplicate', "You're already in.", 409);
		}

		let subscriberId: number;
		if (existing) {
			// Exists but unverified: drop the stale token, issue a fresh one.
			await env.D1_DB.prepare('DELETE FROM newsletter_tokens WHERE subscriber_id = ?')
				.bind(existing.id)
				.run();
			subscriberId = existing.id;
		} else {
			const res = await env.D1_DB.prepare('INSERT INTO subscribers (email, verified) VALUES (?, 0)')
				.bind(email)
				.run();
			subscriberId = res.meta.last_row_id;
		}

		await env.D1_DB.prepare('INSERT INTO newsletter_tokens (subscriber_id, token, expires_at) VALUES (?, ?, ?)')
			.bind(subscriberId, token, expiresAt)
			.run();
	} catch (err) {
		console.error('newsletter subscribe failed', err);
		return fail('invalid', 'Something broke on our end.', 500);
	}

	const origin = request.headers.get('Origin') ?? 'https://humannewell.org';
	await notifyNtfy(
		env.NTFY_URL,
		'New newsletter signup',
		`${email} — confirm: ${origin}/api/newsletter/confirm?token=${token}`,
	);

	return ok({ pending: true });
};
