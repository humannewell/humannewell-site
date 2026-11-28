// Unit tests for POST /api/donate — node env, injectable fakes for
// turnstile / ratelimit / stripe so no network and no CF runtime needed.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { onRequestPost } from './donate';

const mocks = vi.hoisted(() => ({
	verifyTurnstile: vi.fn<(token: string | undefined, secret: string | undefined, ip: string) => Promise<boolean>>(),
	rateLimit: vi.fn<(env: unknown, ip: string, limit?: number, windowSec?: number) => Promise<boolean>>(),
	getStripeClient: vi.fn<(secretKey?: string) => unknown>(),
}));

vi.mock('./_lib/env', () => ({
	getClientIp: () => '203.0.113.9',
}));
vi.mock('./_lib/turnstile', () => ({ verifyTurnstile: mocks.verifyTurnstile }));
vi.mock('./_lib/ratelimit', () => ({ rateLimit: mocks.rateLimit }));
vi.mock('../../src/lib/stripe-server', () => ({ getStripeClient: mocks.getStripeClient }));

function makeFakeClient() {
	const calls: Array<{ amountCents: number; mode: string; origin: string }> = [];
	return {
		calls,
		createCheckoutSession: async (params: { amountCents: number; mode: string; origin: string }) => {
			calls.push(params);
			return { id: 'cs_test_123', url: `https://checkout.stripe.com/c/pay/${params.mode}` };
		},
	};
}

function callDonate(body: unknown, env: Record<string, string | undefined> = {}): Promise<Response> {
	return onRequestPost({
		request: new Request('http://localhost:4321/api/donate', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body),
		}),
		env: env as never,
	});
}

beforeEach(() => {
	mocks.verifyTurnstile.mockResolvedValue(true);
	mocks.rateLimit.mockResolvedValue(true);
});

describe('POST /api/donate', () => {
	it('valid one-time donation -> ok envelope with checkout url, payment mode session', async () => {
		const fake = makeFakeClient();
		mocks.getStripeClient.mockReturnValue(fake);

		const res = await callDonate({ amountCents: 2500, mode: 'one-time' }, { STRIPE_SECRET_KEY: 'sk_test_x' });
		expect(res.status).toBe(200);
		const json = (await res.json()) as any;
		expect(json).toEqual({ ok: true, data: { url: 'https://checkout.stripe.com/c/pay/one-time' } });
		expect(fake.calls).toEqual([
			{ amountCents: 2500, mode: 'one-time', origin: 'http://localhost:4321' },
		]);
	});

	it('valid monthly donation -> subscription-mode session with correct amount and origin', async () => {
		const fake = makeFakeClient();
		mocks.getStripeClient.mockReturnValue(fake);

		const res = await callDonate({ amountCents: 10000, mode: 'monthly' }, { STRIPE_SECRET_KEY: 'sk_test_x' });
		expect(res.status).toBe(200);
		const json = (await res.json()) as any;
		expect(json.ok).toBe(true);
		expect(fake.calls).toEqual([
			{ amountCents: 10000, mode: 'monthly', origin: 'http://localhost:4321' },
		]);
	});

	it('missing STRIPE_SECRET_KEY -> 503 donations_disabled, no session created', async () => {
		mocks.getStripeClient.mockReturnValue(null);

		const res = await callDonate({ amountCents: 2500, mode: 'one-time' }, {});
		expect(res.status).toBe(503);
		const json = (await res.json()) as any;
		expect(json).toEqual({
			ok: false,
			error: { code: 'donations_disabled', message: 'Donations open soon — the well is being plumbed.' },
		});
		expect(mocks.getStripeClient).toHaveBeenCalledWith(undefined);
	});

	it('amount below minimum (99 cents) -> 400 invalid_input', async () => {
		const res = await callDonate({ amountCents: 99, mode: 'one-time' }, { STRIPE_SECRET_KEY: 'sk_test_x' });
		expect(res.status).toBe(400);
		const json = (await res.json()) as any;
		expect(json.ok).toBe(false);
		expect(json.error.code).toBe('invalid_input');
	});

	it('amount above maximum (1_000_001) -> 400 invalid_input', async () => {
		const res = await callDonate({ amountCents: 1_000_001, mode: 'one-time' }, { STRIPE_SECRET_KEY: 'sk_test_x' });
		expect(res.status).toBe(400);
		const json = (await res.json()) as any;
		expect(json.ok).toBe(false);
		expect(json.error.code).toBe('invalid_input');
	});

	it('bad mode -> 400 invalid_input', async () => {
		const res = await callDonate({ amountCents: 2500, mode: 'weekly' }, { STRIPE_SECRET_KEY: 'sk_test_x' });
		expect(res.status).toBe(400);
		const json = (await res.json()) as any;
		expect(json.error.code).toBe('invalid_input');
	});

	it('turnstile failure -> 400 turnstile_failed', async () => {
		mocks.verifyTurnstile.mockResolvedValue(false);

		const res = await callDonate(
			{ amountCents: 2500, mode: 'one-time', 'cf-turnstile-response': 'bogus' },
			{ STRIPE_SECRET_KEY: 'sk_test_x', TURNSTILE_SECRET: '0xsecret' },
		);
		expect(res.status).toBe(400);
		const json = (await res.json()) as any;
		expect(json.error.code).toBe('turnstile_failed');
		expect(mocks.verifyTurnstile).toHaveBeenCalledWith('bogus', '0xsecret', '203.0.113.9');
	});

	it('turnstile skipped when no TURNSTILE_SECRET configured', async () => {
		mocks.getStripeClient.mockReturnValue(makeFakeClient());

		const res = await callDonate({ amountCents: 2500, mode: 'one-time' }, { STRIPE_SECRET_KEY: 'sk_test_x' });
		expect(res.status).toBe(200);
		expect(mocks.verifyTurnstile).not.toHaveBeenCalled();
	});

	it('rate limit hit -> 429 rate_limited', async () => {
		mocks.rateLimit.mockResolvedValue(false);

		const res = await callDonate({ amountCents: 2500, mode: 'one-time' }, { STRIPE_SECRET_KEY: 'sk_test_x' });
		expect(res.status).toBe(429);
		const json = (await res.json()) as any;
		expect(json.error.code).toBe('rate_limited');
	});

	it('stripe SDK throws -> 500 stripe_error envelope, no crash', async () => {
		mocks.getStripeClient.mockReturnValue({
			createCheckoutSession: async () => {
				throw new Error('stripe is down');
			},
		});
		const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

		const res = await callDonate({ amountCents: 2500, mode: 'one-time' }, { STRIPE_SECRET_KEY: 'sk_test_x' });
		expect(res.status).toBe(500);
		const json = (await res.json()) as any;
		expect(json.ok).toBe(false);
		expect(json.error.code).toBe('stripe_error');
		expect(errSpy).toHaveBeenCalled();
		errSpy.mockRestore();
	});
});
