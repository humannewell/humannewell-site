import { afterEach, describe, expect, it, vi } from 'vitest';
import { rateLimit } from './ratelimit';
import { FakeD1 } from './fake-d1';

function env(db: FakeD1) {
	return { D1_DB: db as never };
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('rateLimit()', () => {
	it('allows up to the limit, then blocks within the same window', async () => {
		const db = new FakeD1();
		await expect(rateLimit(env(db), '1.2.3.4', 2, 60)).resolves.toBe(true);
		await expect(rateLimit(env(db), '1.2.3.4', 2, 60)).resolves.toBe(true);
		await expect(rateLimit(env(db), '1.2.3.4', 2, 60)).resolves.toBe(false);
		await expect(rateLimit(env(db), '1.2.3.4', 2, 60)).resolves.toBe(false);
		expect(db.table('rate_limits')).toEqual([
			{ ip: '1.2.3.4', window_start: expect.any(String), count: 4 },
		]);
	});

	it('tracks IPs independently', async () => {
		const db = new FakeD1();
		await expect(rateLimit(env(db), '1.2.3.4', 1, 60)).resolves.toBe(true);
		await expect(rateLimit(env(db), '1.2.3.4', 1, 60)).resolves.toBe(false);
		await expect(rateLimit(env(db), '5.6.7.8', 1, 60)).resolves.toBe(true);
	});

	it('resets in a new window', async () => {
		const base = 1_700_000_000_000;
		const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(base);
		const db = new FakeD1();
		await expect(rateLimit(env(db), '1.2.3.4', 1, 60)).resolves.toBe(true);
		await expect(rateLimit(env(db), '1.2.3.4', 1, 60)).resolves.toBe(false);
		nowSpy.mockReturnValue(base + 61_000);
		await expect(rateLimit(env(db), '1.2.3.4', 1, 60)).resolves.toBe(true);
	});
});
