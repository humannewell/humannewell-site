import { describe, expect, it } from 'vitest';
import { getClientIp } from './env';

describe('getClientIp()', () => {
	it('reads CF-Connecting-IP', () => {
		const req = new Request('https://x.test/', { headers: { 'CF-Connecting-IP': '1.2.3.4' } });
		expect(getClientIp(req)).toBe('1.2.3.4');
	});

	it("falls back to 'unknown' without the header", () => {
		expect(getClientIp(new Request('https://x.test/'))).toBe('unknown');
	});
});
