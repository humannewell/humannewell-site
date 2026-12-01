import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost as careersPost } from './careers';
import { FakeD1 } from './_lib/fake-d1';
import type { Env } from './_lib/env';

type Ctx = Parameters<PagesFunction<Env>>[0];

const NTFY_URL = 'https://ntfy.example/humannewell-forms';

function makeEnv(db: FakeD1, secret = 'turnstile-secret'): Env {
	return { D1_DB: db as never, TURNSTILE_SECRET: secret, NTFY_URL };
}

function ctx(request: Request, env: Env): Ctx {
	return {
		request,
		env,
		params: {},
		data: {},
		functionPath: '',
		waitUntil: () => {},
		next: async () => new Response(''),
	} as unknown as Ctx;
}

function post(
	handler: (c: Ctx) => Response | Promise<Response>,
	url: string,
	body: unknown,
	env: Env,
) {
	const request = new Request(url, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body),
	});
	return handler(ctx(request, env));
}

function stubFetch(opts: { turnstileSuccess?: boolean } = {}) {
	return vi.fn(async (input: string, _init?: RequestInit) => {
		if (input.includes('challenges.cloudflare.com')) {
			return new Response(JSON.stringify({ success: opts.turnstileSuccess ?? true }), {
				status: 200,
			});
		}
		return new Response('{}', { status: 200 });
	});
}

let db: FakeD1;
let env: Env;
let fetchMock: ReturnType<typeof stubFetch>;
let errSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
	db = new FakeD1();
	env = makeEnv(db);
	fetchMock = stubFetch();
	vi.stubGlobal('fetch', fetchMock);
	errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe('POST /api/careers', () => {
	const APPLICATION = {
		role: 'engineering' as const,
		name: 'Jordan',
		email: 'jordan@example.com',
		why: 'I want to help build this and this why is definitely long enough.',
		'cf-turnstile-response': 'tok',
	};

	it('stores the application and notifies', async () => {
		const res = await post(careersPost, 'https://humannewell.org/api/careers', APPLICATION, env);
		expect(res.status).toBe(200);
		await expect(res.json()).resolves.toEqual({ ok: true, data: { received: true } });
		expect(db.table('applications')).toEqual([
			{
				role: 'engineering',
				name: 'Jordan',
				email: 'jordan@example.com',
				links: null,
				why: APPLICATION.why,
			},
		]);
		const ntfy = fetchMock.mock.calls.find(([u]) => String(u) === NTFY_URL);
		const body = JSON.parse((ntfy![1] as RequestInit).body as string) as { title: string; message: string };
		expect(body.title).toBe('New application');
		expect(body.message).toContain('engineering');
	});

	it('400s on schema violation', async () => {
		const res = await post(careersPost, 'https://humannewell.org/api/careers', { ...APPLICATION, why: 'too short' }, env);
		expect(res.status).toBe(400);
		const json = (await res.json()) as { error: { code: string } };
		expect(json.error.code).toBe('invalid');
	});

	it('400s on turnstile failure', async () => {
		fetchMock = stubFetch({ turnstileSuccess: false });
		vi.stubGlobal('fetch', fetchMock);
		const res = await post(careersPost, 'https://humannewell.org/api/careers', APPLICATION, env);
		expect(res.status).toBe(400);
		const json = (await res.json()) as { error: { message: string } };
		expect(json.error.message).toBe('Verification failed.');
	});

	it('429s once the IP is over the window limit', async () => {
		const base = 1_700_000_000_000;
		const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(base);
		const windowStart = new Date(Math.floor(base / 60_000) * 60_000).toISOString();
		db.prepare('INSERT INTO rate_limits (ip, window_start, count) VALUES (?, ?, 1)')
			.bind('unknown', windowStart)
			.run();
		db.table('rate_limits')[0].count = 31;

		const res = await post(careersPost, 'https://humannewell.org/api/careers', APPLICATION, env);
		expect(res.status).toBe(429);
		nowSpy.mockRestore();
	});
});
