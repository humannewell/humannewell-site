import { intakeSchema } from '../../src/lib/schemas';
import { getClientIp, type Env } from './_lib/env';
import { fail, ok } from './_lib/respond';
import { rateLimit } from './_lib/ratelimit';
import { notifyNtfy } from './_lib/notify';
import { verifyTurnstile } from './_lib/turnstile';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
	const ip = getClientIp(request);

	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return fail('invalid', 'Invalid JSON body.', 400);
	}

	const parsed = intakeSchema.safeParse(body);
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
		console.error('intake rate limit failed', err);
		return fail('invalid', 'Something broke on our end.', 500);
	}
	if (!allowed) {
		return fail('rate_limited', 'Slow down a touch.', 429);
	}

	const { name, email, org, category, summary, fundingAmount, links } = parsed.data;
	try {
		await env.D1_DB.prepare(
			'INSERT INTO intake_submissions (name, email, org, category, summary, funding_amount, links) VALUES (?, ?, ?, ?, ?, ?, ?)',
		)
			.bind(name, email, org ?? null, category, summary, fundingAmount ?? null, links ?? null)
			.run();
	} catch (err) {
		console.error('intake insert failed', err);
		return fail('invalid', 'Something broke on our end.', 500);
	}

	await notifyNtfy(
		env.NTFY_URL,
		'New intake',
		`${category} — ${name}: ${summary.slice(0, 140)}`,
	);

	return ok({ received: true });
};
