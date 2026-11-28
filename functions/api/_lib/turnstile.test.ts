import { afterEach, describe, expect, it, vi } from 'vitest';
import { verifyTurnstile } from './turnstile';

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

function siteverifyMock(success: boolean) {
	return vi.fn(async (_input: string, _init?: RequestInit) =>
		new Response(JSON.stringify({ success }), { status: 200 }),
	);
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('verifyTurnstile()', () => {
	it('returns true without calling fetch when secret is unset (dev mode)', async () => {
		const fetchMock = siteverifyMock(true);
		await expect(verifyTurnstile('tok', undefined, '1.2.3.4', fetchMock as never)).resolves.toBe(
			true,
		);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('posts form-encoded secret/response/remoteip and returns true on success', async () => {
		const fetchMock = siteverifyMock(true);
		await expect(verifyTurnstile('tok', 'sec', '1.2.3.4', fetchMock as never)).resolves.toBe(
			true,
		);
		expect(fetchMock).toHaveBeenCalledOnce();
		const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
		expect(url).toBe(VERIFY_URL);
		expect(init.method).toBe('POST');
		const body = new URLSearchParams(init.body as string);
		expect(body.get('secret')).toBe('sec');
		expect(body.get('response')).toBe('tok');
		expect(body.get('remoteip')).toBe('1.2.3.4');
	});

	it('returns false when siteverify reports failure', async () => {
		const fetchMock = siteverifyMock(false);
		await expect(verifyTurnstile('tok', 'sec', '1.2.3.4', fetchMock as never)).resolves.toBe(
			false,
		);
	});

	it('returns false (fail closed) when fetch throws', async () => {
		const fetchMock = vi.fn(async () => {
			throw new Error('network down');
		});
		await expect(verifyTurnstile('tok', 'sec', '1.2.3.4', fetchMock as never)).resolves.toBe(
			false,
		);
	});
});
