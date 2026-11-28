// POST /api/donate — create a Stripe Checkout Session.
// Body: { amountCents, mode: 'one-time' | 'monthly', cf-turnstile-response? }
// 200 {ok:true,data:{url}} -> client redirects to Stripe Checkout.
// 503 {ok:false,error:{code:'donations_disabled'}} when Stripe isn't configured.
import type { Env } from './_lib/env';
import { getClientIp } from './_lib/env';
import { verifyTurnstile } from './_lib/turnstile';
import { rateLimit } from './_lib/ratelimit';
import { ok, fail } from './_lib/respond';
import { donateSchema } from '../../src/lib/schemas';
import { getStripeClient } from '../../src/lib/stripe-server';

interface DonateContext {
	request: Request;
	env: Env;
}

export async function onRequestPost(context: DonateContext): Promise<Response> {
	const { request, env } = context;

	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return fail('invalid_json', 'Request body must be JSON.', 400);
	}

	const parsed = donateSchema.safeParse(body);
	if (!parsed.success) {
		return fail('invalid_input', parsed.error.issues[0]?.message ?? 'Invalid donation.', 400);
	}
	const { amountCents, mode } = parsed.data;

	// Turnstile: enforced only when the secret is configured; token comes
	// from the same JSON body as an optional field.
	if (env.TURNSTILE_SECRET) {
		const token = (body as { 'cf-turnstile-response'?: string })['cf-turnstile-response'];
		const ip = getClientIp(request);
		const human = await verifyTurnstile(token ?? '', env.TURNSTILE_SECRET, ip);
		if (!human) {
			return fail('turnstile_failed', 'Human verification failed. Try again.', 400);
		}
	}

	const ip = getClientIp(request);
	let allowed: boolean;
	try {
		allowed = await rateLimit(env, ip);
	} catch (err) {
		console.error('[donate] rate limit failed:', err);
		return fail('invalid', 'Something broke on our end.', 500);
	}
	if (!allowed) {
		return fail('rate_limited', 'Too many attempts — take a breath and retry.', 429);
	}

	const stripe = getStripeClient(env.STRIPE_SECRET_KEY);
	if (!stripe) {
		return fail('donations_disabled', 'Donations open soon — the well is being plumbed.', 503);
	}

	const origin = new URL(request.url).origin;
	try {
		const session = await stripe.createCheckoutSession({ amountCents, mode, origin });
		return ok({ url: session.url });
	} catch (err) {
		console.error('[donate] stripe checkout failed:', err);
		return fail('stripe_error', 'Could not start checkout. Try again shortly.', 500);
	}
}
