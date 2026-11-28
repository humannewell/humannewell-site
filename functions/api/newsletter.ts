import { newsletterSchema } from '../../src/lib/schemas';
import { CONFIRM_SUBJECT, renderConfirmEmail } from '../../src/emails/templates';
import { getClientIp, type Env } from './_lib/env';
import { fail, ok } from './_lib/respond';
import { rateLimit } from './_lib/ratelimit';
import { notifyNtfy } from './_lib/notify';
import { sendViaSmtp, type SmtpDeps } from './_lib/smtp';
import { verifyTurnstile } from './_lib/turnstile';

interface SubscriberRow {
	id: number;
	verified: number;
}

const DEFAULT_SITE_ORIGIN = 'https://humannewell.org';
const SENDER_ADDRESS = 'well@humannewell.org';
const DEFAULT_SMTP_HOST = 'mail.jordannewell.com';
const DEFAULT_SMTP_PORT = 587;

type SendEmail = typeof sendViaSmtp;

/**
 * POST /api/newsletter — store the double opt-in token, then email the
 * subscriber their confirm link (via Mailcow SMTP when WELL_SMTP_USER/PASS are
 * set; ntfy to the owner is always kept as belt and braces). SMTP unset or
 * failing degrades to the ntfy-only path — never a 500.
 * `send` is injectable for tests; production calls sendViaSmtp directly.
 */
export const onRequestPost: PagesFunction<Env> = ({ request, env }) =>
	handleSubscribe(request, env, sendViaSmtp);

export async function handleSubscribe(
	request: Request,
	env: Env,
	send: SendEmail,
	deps: SmtpDeps = {},
): Promise<Response> {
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

	const siteOrigin = env.SITE_ORIGIN ?? DEFAULT_SITE_ORIGIN;
	const confirmUrl = `${siteOrigin}/api/newsletter/confirm?token=${token}`;

	if (env.WELL_SMTP_USER && env.WELL_SMTP_PASS) {
		try {
			const { html, text } = renderConfirmEmail(confirmUrl);
			await send(
				{
					host: env.SMTP_HOST ?? DEFAULT_SMTP_HOST,
					port: env.SMTP_PORT ? Number(env.SMTP_PORT) : DEFAULT_SMTP_PORT,
					user: env.WELL_SMTP_USER,
					pass: env.WELL_SMTP_PASS,
					from: SENDER_ADDRESS,
					to: email,
					subject: CONFIRM_SUBJECT,
					html,
					text,
				},
				deps,
			);
		} catch (err) {
			console.error('newsletter confirm email failed', err);
		}
	}

	await notifyNtfy(env.NTFY_URL, 'New newsletter signup', `${email} — confirm: ${confirmUrl}`);

	return ok({ pending: true });
}
