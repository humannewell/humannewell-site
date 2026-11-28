// Unit tests for POST /api/stripe/webhook — raw-body + HMAC signature
// handling with a fake Stripe client and an in-memory D1 fake.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createHmac } from 'node:crypto';
import { onRequestPost } from './webhook';

const mocks = vi.hoisted(() => ({
	getStripeClient: vi.fn<(secretKey?: string) => unknown>(),
}));

vi.mock('../../../src/lib/stripe-server', () => ({ getStripeClient: mocks.getStripeClient }));

const WEBHOOK_SECRET = 'whsec_test_123';

// --- fakes ---------------------------------------------------------------

function signPayload(payload: string, secret = WEBHOOK_SECRET, timestamp = Math.floor(Date.now() / 1000)): string {
	const v1 = createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex');
	return `t=${timestamp},v1=${v1}`;
}

function makeFakeClient() {
	// Mirrors stripe.webhooks.constructEvent: throws on bad signature,
	// otherwise parses the payload.
	return {
		createCheckoutSession: async () => ({ id: 'cs_x', url: 'https://x' }),
		constructWebhookEvent(payload: string, sig: string, secret: string) {
			const m = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(sig);
			if (!m) throw new Error('No signature in header');
			const expected = createHmac('sha256', secret).update(`${m[1]}.${payload}`).digest('hex');
			if (expected !== m[2]) throw new Error('Signature mismatch');
			return JSON.parse(payload);
		},
	};
}

function makeD1() {
	const statements: Array<{ sql: string; params: unknown[] }> = [];
	let lastSql = '';
	return {
		statements,
		prepare(sql: string) {
			lastSql = sql;
			return {
				bind(...params: unknown[]) {
					statements.push({ sql: lastSql, params });
					return { run: async () => ({ success: true }) };
				},
			};
		},
	};
}

function callWebhookWithD1(payload: string, sig: string, d1: ReturnType<typeof makeD1>, env: Record<string, string | undefined> = {}) {
	return onRequestPost({
		request: new Request('http://localhost:4321/api/stripe/webhook', {
			method: 'POST',
			headers: { 'content-type': 'application/json', 'stripe-signature': sig },
			body: payload,
		}),
		env: { STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET, ...env, D1_DB: d1 } as never,
	});
}

function checkoutCompletedEvent(fields: Record<string, unknown> = {}) {
	return {
		id: 'evt_1',
		type: 'checkout.session.completed',
		data: {
			object: {
				id: 'cs_test_abc',
				mode: 'payment',
				amount_total: 5000,
				currency: 'usd',
				payment_intent: 'pi_test_1',
				customer_details: { email: 'donor@example.com' },
				...fields,
			},
		},
	};
}

beforeEach(() => {
	mocks.getStripeClient.mockReturnValue(makeFakeClient());
});

// --- tests ---------------------------------------------------------------

describe('POST /api/stripe/webhook', () => {
	it('missing STRIPE_WEBHOOK_SECRET -> 503 donations_disabled envelope', async () => {
		const d1 = makeD1();
		const res = await callWebhookWithD1('{}', '', d1, { STRIPE_WEBHOOK_SECRET: undefined });
		expect(res.status).toBe(503);
		const json = await res.json();
		expect(json).toEqual({
			ok: false,
			error: { code: 'donations_disabled', message: 'Donations open soon — the well is being plumbed.' },
		});
	});

	it('valid signed checkout.session.completed -> D1 upsert with right fields, 200 received', async () => {
		const d1 = makeD1();
		const payload = JSON.stringify(checkoutCompletedEvent());
		const res = await callWebhookWithD1(payload, signPayload(payload), d1);

		expect(res.status).toBe(200);
		const json = await res.json();
		expect(json).toEqual({ ok: true, data: { received: true } });
		expect(d1.statements).toHaveLength(1);
		expect(d1.statements[0].sql).toContain('ON CONFLICT(stripe_session_id) DO UPDATE SET status = excluded.status');
		expect(d1.statements[0].params).toEqual([
			'cs_test_abc', // stripe_session_id
			'pi_test_1', // stripe_payment_intent
			'donor@example.com', // email
			5000, // amount
			'usd', // currency
			0, // recurring (one-time)
			'paid', // status
		]);
	});

	it('subscription checkout session -> recurring = 1', async () => {
		const d1 = makeD1();
		const payload = JSON.stringify(checkoutCompletedEvent({ mode: 'subscription' }));
		const res = await callWebhookWithD1(payload, signPayload(payload), d1);

		expect(res.status).toBe(200);
		expect(d1.statements[0].params[5]).toBe(1);
	});

	it('tampered signature -> 400 plain text, no D1 write', async () => {
		const d1 = makeD1();
		const payload = JSON.stringify(checkoutCompletedEvent());
		const res = await callWebhookWithD1(payload, signPayload(payload, 'whsec_wrong'), d1);

		expect(res.status).toBe(400);
		expect(await res.text()).toBe('Invalid signature');
		expect(d1.statements).toHaveLength(0);
	});

	it('missing signature header -> 400', async () => {
		const d1 = makeD1();
		const payload = JSON.stringify(checkoutCompletedEvent());
		const res = await callWebhookWithD1(payload, '', d1);
		expect(res.status).toBe(400);
		expect(d1.statements).toHaveLength(0);
	});

	it('invoice.paid with subscription metadata -> upsert keyed by checkout session id, recurring = 1', async () => {
		const d1 = makeD1();
		const payload = JSON.stringify({
			id: 'evt_2',
			type: 'invoice.paid',
			data: {
				object: {
					id: 'in_test_1',
					amount_paid: 10000,
					currency: 'usd',
					customer_email: 'monthly@example.com',
					subscription_details: { metadata: { stripe_session_id: 'cs_test_sub' } },
				},
			},
		});
		const res = await callWebhookWithD1(payload, signPayload(payload), d1);

		expect(res.status).toBe(200);
		expect(d1.statements[0].params).toEqual(['cs_test_sub', null, 'monthly@example.com', 10000, 'usd', 1, 'paid']);
	});

	it('invoice.paid without subscription metadata -> falls back to invoice id', async () => {
		const d1 = makeD1();
		const payload = JSON.stringify({
			id: 'evt_3',
			type: 'invoice.paid',
			data: {
				object: { id: 'in_test_2', amount_paid: 2500, currency: 'usd', customer_email: 'x@example.com' },
			},
		});
		const res = await callWebhookWithD1(payload, signPayload(payload), d1);

		expect(res.status).toBe(200);
		expect(d1.statements[0].params[0]).toBe('in_test_2');
		expect(d1.statements[0].params[5]).toBe(1); // recurring
	});

	it('unknown event type -> 200 received:true, no D1 write', async () => {
		const d1 = makeD1();
		const payload = JSON.stringify({ id: 'evt_4', type: 'customer.created', data: { object: { id: 'cus_1' } } });
		const res = await callWebhookWithD1(payload, signPayload(payload), d1);

		expect(res.status).toBe(200);
		const json = await res.json();
		expect(json).toEqual({ ok: true, data: { received: true } });
		expect(d1.statements).toHaveLength(0);
	});

	it('upsert is idempotent on replay (same session id, status refreshed)', async () => {
		const d1 = makeD1();
		const payload = JSON.stringify(checkoutCompletedEvent());
		await callWebhookWithD1(payload, signPayload(payload), d1);
		await callWebhookWithD1(payload, signPayload(payload), d1);

		expect(d1.statements).toHaveLength(2);
		expect(d1.statements[1].sql).toMatch(/ON CONFLICT\(stripe_session_id\) DO UPDATE/i);
	});
});
