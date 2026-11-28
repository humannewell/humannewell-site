import { afterEach, describe, expect, it, vi } from 'vitest';
import { notifyNtfy } from './notify';

const NTFY_URL = 'https://ntfy.example/humannewell-forms';

afterEach(() => {
	vi.restoreAllMocks();
});

describe('notifyNtfy()', () => {
	it('is a no-op when the url is unset', async () => {
		const fetchMock = vi.fn();
		await notifyNtfy(undefined, 'New contact', 'hi', fetchMock as never);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('posts JSON with the topic parsed from the url path', async () => {
		const fetchMock = vi.fn(async (_input: string, _init?: RequestInit) =>
			new Response('{}', { status: 200 }),
		);
		await notifyNtfy(NTFY_URL, 'New contact', 'Jordan says hi', fetchMock as never);
		expect(fetchMock).toHaveBeenCalledOnce();
		const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
		expect(url).toBe(NTFY_URL);
		expect(init.method).toBe('POST');
		expect(JSON.parse(init.body as string)).toEqual({
			topic: 'humannewell-forms',
			title: 'New contact',
			message: 'Jordan says hi',
		});
	});

	it('swallows fetch failures (non-fatal)', async () => {
		const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
		const fetchMock = vi.fn(async () => {
			throw new Error('ntfy down');
		});
		await expect(
			notifyNtfy(NTFY_URL, 'New contact', 'hi', fetchMock as never),
		).resolves.toBeUndefined();
		expect(errSpy).toHaveBeenCalledOnce();
	});
});
