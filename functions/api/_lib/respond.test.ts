import { describe, expect, it } from 'vitest';
import { fail, ok } from './respond';

describe('ok()', () => {
	it('wraps data in the success envelope with default 200', async () => {
		const res = ok({ received: true });
		expect(res.status).toBe(200);
		await expect(res.json()).resolves.toEqual({ ok: true, data: { received: true } });
	});

	it('honors a custom status', () => {
		expect(ok({}, 201).status).toBe(201);
	});
});

describe('fail()', () => {
	it('wraps code + message in the error envelope', async () => {
		const res = fail('rate_limited', 'Slow down a touch.', 429);
		expect(res.status).toBe(429);
		await expect(res.json()).resolves.toEqual({
			ok: false,
			error: { code: 'rate_limited', message: 'Slow down a touch.' },
		});
	});
});
