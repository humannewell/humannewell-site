// Thin, injectable Stripe wrapper so API handlers stay testable.
// The real `stripe` SDK is only constructed when a secret key is present;
// tests inject a fake via `getStripeClient` mocking.
import Stripe from 'stripe';

export interface StripeClient {
	/**
	 * Create a Stripe Checkout Session.
	 * mode 'one-time' -> mode:'payment' (single charge)
	 * mode 'monthly'  -> mode:'subscription' (price_data recurring interval month)
	 */
	createCheckoutSession(params: {
		amountCents: number;
		mode: 'one-time' | 'monthly';
		origin: string;
	}): Promise<{ id: string; url: string }>;

	/** Verify + parse a webhook delivery from its raw body + signature header. */
	constructWebhookEvent(payload: string, sig: string, secret: string): unknown;
}

export function getStripeClient(secretKey?: string): StripeClient | null {
	if (!secretKey) return null;

	// No apiVersion override: the SDK pins its own default API version
	// (do not hand-pin an older one here).
	const stripe = new Stripe(secretKey);

	return {
		async createCheckoutSession({ amountCents, mode, origin }) {
			const session = await stripe.checkout.sessions.create({
				mode: mode === 'monthly' ? 'subscription' : 'payment',
				line_items: [
					{
						quantity: 1,
						price_data: {
							currency: 'usd',
							unit_amount: amountCents,
							product_data: { name: 'humannewell donation' },
							...(mode === 'monthly' ? { recurring: { interval: 'month' as const } } : {}),
						},
					},
				],
				success_url: `${origin}/donate/thanks?session_id={CHECKOUT_SESSION_ID}`,
				cancel_url: `${origin}/donate/cancelled`,
			});
			return { id: session.id, url: session.url as string };
		},

		constructWebhookEvent(payload: string, sig: string, secret: string) {
			return stripe.webhooks.constructEvent(payload, sig, secret);
		},
	};
}
