import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost as contactPost } from './contact';
import { onRequestPost as newsletterPost, handleSubscribe } from './newsletter';
import { onRequestGet as confirmGet } from './newsletter/confirm';
import { onRequestPost as intakePost } from './intake';
import { FakeD1 } from './_lib/fake-d1';
import type { Env } from './_lib/env';
import { sendViaSmtp } from './_lib/smtp';

type Ctx = Parameters<PagesFunction<Env>>[0];

const NTFY_URL = 'https://ntfy.example/humannewell-forms';
const CONTACT = {
	name: 'Jordan',
	email: 'jordan@example.com',
	message: 'This is a perfectly long test message.',
	'cf-turnstile-response': 'tok',
};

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

function seedSubscriber(db: FakeD1, email: string, verified = 0): number {
	db.prepare('INSERT INTO subscribers (email, verified) VALUES (?, 0)').bind(email).run();
	const row = db.table('subscribers').find((r) => r.email === email)!;
	if (verified) row.verified = 1;
	return row.id as number;
}

function seedToken(db: FakeD1, subscriberId: number, token: string, expiresAt: string) {
	db.prepare('INSERT INTO newsletter_tokens (subscriber_id, token, expires_at) VALUES (?, ?, ?)')
		.bind(subscriberId, token, expiresAt)
		.run();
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

describe('POST /api/contact', () => {
	it('stores the message, notifies, and returns ok', async () => {
		const res = await post(contactPost, 'https://humannewell.org/api/contact', CONTACT, env);
		expect(res.status).toBe(200);
		await expect(res.json()).resolves.toEqual({ ok: true, data: { received: true } });
		expect(db.table('contacts')).toEqual([
			{ name: 'Jordan', email: 'jordan@example.com', message: CONTACT.message },
		]);
		const ntfy = fetchMock.mock.calls.find(([u]) => String(u) === NTFY_URL);
		expect(ntfy).toBeTruthy();
		expect(JSON.parse((ntfy![1] as RequestInit).body as string).title).toBe('New contact');
	});

	it('400s on schema violation with the first issue message', async () => {
		const res = await post(contactPost, 'https://humannewell.org/api/contact', { ...CONTACT, email: 'nope' }, env);
		expect(res.status).toBe(400);
		const json = (await res.json()) as { ok: boolean; error: { code: string; message: string } };
		expect(json.ok).toBe(false);
		expect(json.error.code).toBe('invalid');
		expect(json.error.message).toBe('Please enter a valid email address.');
		expect(db.table('contacts')).toEqual([]);
	});

	it('400s on turnstile failure', async () => {
		fetchMock = stubFetch({ turnstileSuccess: false });
		vi.stubGlobal('fetch', fetchMock);
		const res = await post(contactPost, 'https://humannewell.org/api/contact', CONTACT, env);
		expect(res.status).toBe(400);
		const json = (await res.json()) as { error: { code: string; message: string } };
		expect(json.error).toEqual({ code: 'invalid', message: 'Verification failed.' });
	});

	it('429s once the IP is over the window limit', async () => {
		const base = 1_700_000_000_000;
		const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(base);
		const windowStart = new Date(Math.floor(base / 60_000) * 60_000).toISOString();
		db.prepare('INSERT INTO rate_limits (ip, window_start, count) VALUES (?, ?, 1)')
			.bind('unknown', windowStart)
			.run();
		db.table('rate_limits')[0].count = 31;

		const res = await post(contactPost, 'https://humannewell.org/api/contact', CONTACT, env);
		expect(res.status).toBe(429);
		const json = (await res.json()) as { error: { code: string; message: string } };
		expect(json.error).toEqual({ code: 'rate_limited', message: 'Slow down a touch.' });
		nowSpy.mockRestore();
	});

	it('500s on a D1 failure', async () => {
		db.nextError = new Error('d1 down');
		const res = await post(contactPost, 'https://humannewell.org/api/contact', CONTACT, env);
		expect(res.status).toBe(500);
		const json = (await res.json()) as { error: { message: string } };
		expect(json.error.message).toBe('Something broke on our end.');
		expect(errSpy).toHaveBeenCalled();
	});
});

describe('POST /api/newsletter', () => {
	it('creates an unverified subscriber plus a 24h token', async () => {
		const res = await post(newsletterPost, 'https://humannewell.org/api/newsletter', { email: 'sub@example.com', 'cf-turnstile-response': 'tok' }, env);
		expect(res.status).toBe(200);
		await expect(res.json()).resolves.toEqual({ ok: true, data: { pending: true } });

		expect(db.table('subscribers')).toEqual([{ id: 1, email: 'sub@example.com', verified: 0 }]);
		const token = db.table('newsletter_tokens')[0] as { subscriber_id: number; token: string; expires_at: string };
		expect(token.subscriber_id).toBe(1);
		expect(token.token).toMatch(/[0-9a-f-]{36}/);
		expect(new Date(token.expires_at).getTime()).toBeGreaterThan(Date.now() + 23 * 60 * 60 * 1000);

		const ntfy = fetchMock.mock.calls.find(([u]) => String(u) === NTFY_URL);
		const body = JSON.parse((ntfy![1] as RequestInit).body as string) as { message: string };
		expect(body.message).toContain(`/api/newsletter/confirm?token=${token.token}`);
	});

	it('409s when the subscriber is already verified', async () => {
		seedSubscriber(db, 'sub@example.com', 1);
		const res = await post(newsletterPost, 'https://humannewell.org/api/newsletter', { email: 'sub@example.com', 'cf-turnstile-response': 'tok' }, env);
		expect(res.status).toBe(409);
		const json = (await res.json()) as { error: { code: string; message: string } };
		expect(json.error).toEqual({ code: 'duplicate', message: "You're already in." });
	});

	it('reissues a fresh token for an unverified subscriber', async () => {
		const id = seedSubscriber(db, 'sub@example.com', 0);
		seedToken(db, id, 'old-token', new Date(Date.now() + 1000).toISOString());

		const res = await post(newsletterPost, 'https://humannewell.org/api/newsletter', { email: 'sub@example.com', 'cf-turnstile-response': 'tok' }, env);
		expect(res.status).toBe(200);

		const tokens = db.table('newsletter_tokens') as { token: string }[];
		expect(tokens).toHaveLength(1);
		expect(tokens[0].token).not.toBe('old-token');
	});

	it('400s on an invalid email', async () => {
		const res = await post(newsletterPost, 'https://humannewell.org/api/newsletter', { email: 'bad' }, env);
		expect(res.status).toBe(400);
		const json = (await res.json()) as { error: { message: string } };
		expect(json.error.message).toBe('Please enter a valid email address.');
	});

	function subscribeRequest(email: string): Request {
		return new Request('https://humannewell.org/api/newsletter', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ email, 'cf-turnstile-response': 'tok' }),
		});
	}

	it('emails the subscriber the confirm link when SMTP secrets are set', async () => {
		env = makeEnv(db);
		env.WELL_SMTP_USER = 'well@humannewell.org';
		env.WELL_SMTP_PASS = 'sekret';
		const send = vi.fn<typeof sendViaSmtp>(async () => {});

		const res = await handleSubscribe(subscribeRequest('sub@example.com'), env, send);
		expect(res.status).toBe(200);

		expect(send).toHaveBeenCalledTimes(1);
		const opts = send.mock.calls[0][0] as { to: string; from: string; subject: string; html: string; text: string };
		expect(opts.to).toBe('sub@example.com');
		expect(opts.from).toBe('well@humannewell.org');
		expect(opts.subject).toBe('Confirm your spot at the well');
		const token = (db.table('newsletter_tokens')[0] as { token: string }).token;
		const confirmUrl = `https://humannewell.org/api/newsletter/confirm?token=${token}`;
		expect(opts.html).toContain(confirmUrl);
		expect(opts.text).toContain(confirmUrl);

		// Owner ntfy ping still fires (belt and braces).
		const ntfy = fetchMock.mock.calls.find(([u]) => String(u) === NTFY_URL);
		expect(ntfy).toBeTruthy();
		expect(JSON.parse((ntfy![1] as RequestInit).body as string).message).toContain(confirmUrl);
	});

	it('skips the subscriber email when SMTP secrets are unset', async () => {
		const send = vi.fn<typeof sendViaSmtp>(async () => {});
		const res = await handleSubscribe(subscribeRequest('sub@example.com'), env, send);
		expect(res.status).toBe(200);
		await expect(res.json()).resolves.toEqual({ ok: true, data: { pending: true } });
		expect(send).not.toHaveBeenCalled();
	});

	it('still 200s (and pings ntfy) when the SMTP send throws', async () => {
		env = makeEnv(db);
		env.WELL_SMTP_USER = 'well@humannewell.org';
		env.WELL_SMTP_PASS = 'sekret';
		const send = vi.fn<typeof sendViaSmtp>(async () => {
			throw new Error('SMTP 550 rejected');
		});

		const res = await handleSubscribe(subscribeRequest('sub@example.com'), env, send);
		expect(res.status).toBe(200);
		await expect(res.json()).resolves.toEqual({ ok: true, data: { pending: true } });
		const ntfy = fetchMock.mock.calls.find(([u]) => String(u) === NTFY_URL);
		expect(ntfy).toBeTruthy();
	});
});

describe('GET /api/newsletter/confirm', () => {
	function confirm(token: string) {
		const request = new Request(`https://humannewell.org/api/newsletter/confirm?token=${token}`, {
			headers: { Accept: 'text/html' },
		});
		return confirmGet(ctx(request, env));
	}

	it('verifies the subscriber, deletes the token, and 302s ?subscribed=1', async () => {
		const id = seedSubscriber(db, 'sub@example.com');
		seedToken(db, id, 'good-token', new Date(Date.now() + 60_000).toISOString());

		const res = await confirm('good-token');
		expect(res.status).toBe(302);
		expect(res.headers.get('location')).toBe('https://humannewell.org/?subscribed=1');
		expect(db.table('subscribers')[0].verified).toBe(1);
		expect(db.table('newsletter_tokens')).toEqual([]);
	});

	it('302s ?subscribed=0 for an expired token', async () => {
		const id = seedSubscriber(db, 'sub@example.com');
		seedToken(db, id, 'stale-token', new Date(Date.now() - 1000).toISOString());

		const res = await confirm('stale-token');
		expect(res.status).toBe(302);
		expect(res.headers.get('location')).toBe('https://humannewell.org/?subscribed=0');
		expect(db.table('subscribers')[0].verified).toBe(0);
	});

	it('302s ?subscribed=0 for an unknown token', async () => {
		const res = await confirm('no-such-token');
		expect(res.status).toBe(302);
		expect(res.headers.get('location')).toBe('https://humannewell.org/?subscribed=0');
	});
});

describe('POST /api/intake', () => {
	const INTAKE = {
		name: 'Jordan',
		email: 'jordan@example.com',
		category: 'funding' as const,
		summary: 'We want to fund a project and this summary is definitely long enough.',
		'cf-turnstile-response': 'tok',
	};

	it('stores the submission with nullable fields as null and notifies', async () => {
		const res = await post(intakePost, 'https://humannewell.org/api/intake', INTAKE, env);
		expect(res.status).toBe(200);
		await expect(res.json()).resolves.toEqual({ ok: true, data: { received: true } });
		expect(db.table('intake_submissions')).toEqual([
			{
				name: 'Jordan',
				email: 'jordan@example.com',
				org: null,
				category: 'funding',
				summary: INTAKE.summary,
				funding_amount: null,
				links: null,
			},
		]);
		const ntfy = fetchMock.mock.calls.find(([u]) => String(u) === NTFY_URL);
		const body = JSON.parse((ntfy![1] as RequestInit).body as string) as { title: string; message: string };
		expect(body.title).toBe('New intake');
		expect(body.message).toContain('funding');
	});

	it('400s on schema violation', async () => {
		const res = await post(intakePost, 'https://humannewell.org/api/intake', { ...INTAKE, summary: 'too short' }, env);
		expect(res.status).toBe(400);
		const json = (await res.json()) as { error: { code: string } };
		expect(json.error.code).toBe('invalid');
	});

	it('400s on turnstile failure', async () => {
		fetchMock = stubFetch({ turnstileSuccess: false });
		vi.stubGlobal('fetch', fetchMock);
		const res = await post(intakePost, 'https://humannewell.org/api/intake', INTAKE, env);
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

		const res = await post(intakePost, 'https://humannewell.org/api/intake', INTAKE, env);
		expect(res.status).toBe(429);
		nowSpy.mockRestore();
	});
});
