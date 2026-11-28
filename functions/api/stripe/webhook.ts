// POST /api/stripe/webhook — Stripe -> server webhook receiver.
// CRITICAL: raw body via request.text() — request.json() would break the
// signature check (the HMAC covers the exact bytes Stripe signed).
// No turnstile / rate limit here: the caller is Stripe, not a browser.
import type { Env } from '../_lib/env';
import { ok, fail } from '../_lib/respond';
import { getStripeClient } from '../../../src/lib/stripe-server';

interface WebhookContext {
	request: Request;
	env: Env;
}

interface StripeEvent {
	type: string;
	data: { object: Record<string, any> };
}

// INSERT ... ON CONFLICT(stripe_session_id) DO UPDATE SET status — webhooks
// can replay; keep the first row, refresh the status.
const UPSERT_SQL = `INSERT INTO donations
	(stripe_session_id, stripe_payment_intent, email, amount, currency, recurring, status)
	VALUES (?, ?, ?, ?, ?, ?, ?)
	ON CONFLICT(stripe_session_id) DO UPDATE SET status = excluded.status`;

export async function onRequestPost(context: WebhookContext): Promise<Response> {
	const { request, env } = context;

	if (!env.STRIPE_WEBHOOK_SECRET) {
		return fail('donations_disabled', 'Donations open soon — the well is being plumbed.', 503);
	}
	const stripe = getStripeClient(env.STRIPE_SECRET_KEY);
	if (!stripe) {
		return fail('donations_disabled', 'Donations open soon — the well is being plumbed.', 503);
	}

	const payload = await request.text();
	const sig = request.headers.get('stripe-signature') ?? '';

	let event: StripeEvent;
	try {
		event = stripe.constructWebhookEvent(payload, sig, env.STRIPE_WEBHOOK_SECRET) as StripeEvent;
	} catch (err) {
		console.error('[webhook] signature verification failed:', err);
		return new Response('Invalid signature', { status: 400 });
	}

	if (event.type === 'checkout.session.completed') {
		const session = event.data.object;
		await env.D1_DB.prepare(UPSERT_SQL)
			.bind(
				session.id,
				session.payment_intent ?? null,
				session.customer_details?.email ?? null,
				session.amount_total ?? 0,
				session.currency ?? 'usd',
				session.mode === 'subscription' ? 1 : 0,
				'paid',
			)
			.run();
		return ok({ received: true });
	}

	if (event.type === 'invoice.paid') {
		// Recurring gift: prefer the originating checkout session id carried in
		// subscription metadata so renewals upsert the same row; otherwise fall
		// back to the invoice id as the record key.
		const invoice = event.data.object;
		const sessionId =
			invoice.subscription_details?.metadata?.stripe_session_id ?? invoice.id;
		await env.D1_DB.prepare(UPSERT_SQL)
			.bind(
				sessionId,
				invoice.payment_intent ?? null,
				invoice.customer_email ?? invoice.customer_details?.email ?? null,
				invoice.amount_paid ?? 0,
				invoice.currency ?? 'usd',
				1,
				'paid',
			)
			.run();
		return ok({ received: true });
	}

	// Handled-and-ignored: acknowledge everything else so Stripe stops retrying.
	return ok({ received: true });
}
