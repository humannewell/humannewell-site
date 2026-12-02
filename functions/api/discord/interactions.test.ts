import { beforeEach, describe, expect, it } from 'vitest';
import { onRequestPost } from './interactions';
import { COMMAND_NAMES } from './copy';
import { FakeD1 } from '../_lib/fake-d1';
import type { Env } from '../_lib/env';

type Ctx = Parameters<PagesFunction<Env>>[0];

const enc = new TextEncoder();

function toHex(buf: ArrayBuffer): string {
	return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function makeKeys(): Promise<{ priv: CryptoKey; pubHex: string }> {
	const kp = (await crypto.subtle.generateKey(
		{ name: 'Ed25519' },
		true,
		['sign', 'verify'],
	)) as CryptoKeyPair;
	return {
		priv: kp.privateKey,
		pubHex: toHex((await crypto.subtle.exportKey('raw', kp.publicKey)) as ArrayBuffer),
	};
}

let db: FakeD1;
let keys: Awaited<ReturnType<typeof makeKeys>>;

beforeEach(async () => {
	db = new FakeD1();
	keys = await makeKeys();
});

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

async function call(body: string, opts: { dropHeaders?: boolean } = {}): Promise<Response> {
	const ts = String(Math.floor(Date.now() / 1000));
	const headers: Record<string, string> = { 'CF-Connecting-IP': '10.0.0.1' };
	if (!opts.dropHeaders) {
		headers['X-Signature-Ed25519'] = toHex(
			await crypto.subtle.sign({ name: 'Ed25519' }, keys.priv, enc.encode(ts + body)),
		);
		headers['X-Signature-Timestamp'] = ts;
	}
	const request = new Request('https://humannewell.org/api/discord/interactions', {
		method: 'POST',
		headers,
		body,
	});
	const env: Env = { D1_DB: db as never, DISCORD_PUBLIC_KEY: keys.pubHex };
	return onRequestPost(ctx(request, env));
}

describe('POST /api/discord/interactions', () => {
	it('answers PING with {"type":1}', async () => {
		const res = await call(JSON.stringify({ type: 1 }));
		expect(res.status).toBe(200);
		await expect(res.json()).resolves.toEqual({ type: 1 });
	});

	it('answers every registered command with a type 4 embed', async () => {
		for (const name of COMMAND_NAMES) {
			const res = await call(JSON.stringify({ type: 2, data: { name } }));
			expect(res.status).toBe(200);
			const payload = (await res.json()) as { type: number; data?: { embeds?: unknown[] } };
			expect(payload.type).toBe(4);
			expect(payload.data?.embeds).toHaveLength(1);
		}
	});

	it('rejects unsigned requests with 401', async () => {
		const res = await call(JSON.stringify({ type: 1 }), { dropHeaders: true });
		expect(res.status).toBe(401);
	});

	it('rejects a tampered body with 401', async () => {
		const signed = JSON.stringify({ type: 1 });
		const ts = String(Math.floor(Date.now() / 1000));
		const headers = {
			'X-Signature-Ed25519': toHex(
				await crypto.subtle.sign({ name: 'Ed25519' }, keys.priv, enc.encode(ts + signed)),
			),
			'X-Signature-Timestamp': ts,
			'CF-Connecting-IP': '10.0.0.1',
		};
		const request = new Request('https://humannewell.org/api/discord/interactions', {
			method: 'POST',
			headers,
			body: signed + 'tamper',
		});
		const env: Env = { D1_DB: db as never, DISCORD_PUBLIC_KEY: keys.pubHex };
		expect((await onRequestPost(ctx(request, env))).status).toBe(401);
	});

	it('rejects an unknown command with 400', async () => {
		const res = await call(JSON.stringify({ type: 2, data: { name: 'nope' } }));
		expect(res.status).toBe(400);
	});

	it('rejects signed garbage JSON with 400', async () => {
		const res = await call('not json');
		expect(res.status).toBe(400);
	});

	describe('/draw', () => {
		it('answers with a type 4 embed', async () => {
			const res = await call(JSON.stringify({ type: 2, data: { name: 'draw' } }));
			expect(res.status).toBe(200);
			const payload = (await res.json()) as { type: number; data?: { embeds: { title: string }[] } };
			expect(payload.type).toBe(4);
			expect(payload.data?.embeds[0].title).toBe('A card from the well');
		});
	});

	describe('/daily', () => {
		const today = new Date().toISOString().slice(0, 10);

		it('answers the prompt with three buttons and no answer reveal', async () => {
			const res = await call(
				JSON.stringify({ type: 2, data: { name: 'daily' }, member: { user: { id: 'u1', username: 'jordan' } } }),
			);
			expect(res.status).toBe(200);
			const payload = (await res.json()) as {
				type: number;
				data?: { embeds: { description: string }[]; components: { components: { custom_id: string }[] }[] };
			};
			expect(payload.type).toBe(4);
			const buttons = payload.data!.components[0].components;
			expect(buttons).toHaveLength(3);
			for (const b of buttons) {
				expect(b.custom_id).toMatch(new RegExp(`^daily:${today}:(recycle|dropoff|trash)$`));
			}
			// The prompt must not leak today's answer.
			expect(payload.data!.embeds[0].description).not.toMatch(/Correct|correct answer/i);
		});

		async function press(choice: string): Promise<{ payload: Record<string, unknown>; status: number }> {
			const res = await call(
				JSON.stringify({
					type: 3,
					data: { custom_id: `daily:${today}:${choice}` },
					member: { user: { id: 'u1', username: 'jordan' } },
				}),
			);
			return { payload: (await res.json()) as Record<string, unknown>, status: res.status };
		}

		it('records a first guess and reports the verdict + leaderboard', async () => {
			const { payload, status } = await press('recycle');
			expect(status).toBe(200);
			expect((payload as { data?: { flags?: number } }).data?.flags).toBe(64); // ephemeral
			const desc = (payload as { data?: { embeds: { description: string }[] } }).data!.embeds[0].description;
			expect(desc).toMatch(/Streak/i);
			const rows = db.table('daily_scores');
			expect(rows).toHaveLength(1);
			expect(rows[0]).toMatchObject({ user_id: 'u1', username: 'jordan', guess_total: 1, last_day: today });
		});

		it('blocks a second guess the same day', async () => {
			await press('recycle');
			const item = (await import('./daily-items')).dailyItem(today);
			const wrong = item.answer === 'recycle' ? 'trash' : 'recycle';
			const res = await call(
				JSON.stringify({
					type: 3,
					data: { custom_id: `daily:${today}:${wrong}` },
					member: { user: { id: 'u1', username: 'jordan' } },
				}),
			);
			const payload = (await res.json()) as { data?: { embeds: { title: string; description: string }[] } };
			expect(payload.data!.embeds[0].title).toMatch(/One guess a day/);
			expect(db.table('daily_scores')).toHaveLength(1); // no new row, no overwrite
		});

		it('continues a streak on a consecutive-day correct run', async () => {
			const { dailyItem } = await import('./daily-items');
			const item = dailyItem(today);
			const wrong = item.answer === 'recycle' ? 'trash' : 'recycle';
			await press(item.answer); // today, correct → streak 1
			// Simulate yesterday's correct play: rewind last_day + set streak.
			const yday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
			db.nextError = null;
			const row = db.table('daily_scores')[0];
			row.last_day = yday;
			row.current_streak = 1;
			await press(item.answer);
			expect(db.table('daily_scores')[0].current_streak).toBe(2);
		});

		it('breaks the streak on a miss after a prior correct day', async () => {
			const { dailyItem } = await import('./daily-items');
			const item = dailyItem(today);
			const wrong = item.answer === 'recycle' ? 'dropoff' : 'recycle';
			await press(item.answer);
			// Simulate a four-day streak carried into yesterday.
			const row = db.table('daily_scores')[0];
			const yday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
			row.last_day = yday;
			row.current_streak = 4;
			row.best_streak = 4;
			await press(wrong);
			const after = db.table('daily_scores')[0];
			expect(after.current_streak).toBe(0);
			expect(after.best_streak).toBe(4); // best survives
		});

		it('answers old cards without touching the ledger', async () => {
			const res = await call(
				JSON.stringify({
					type: 3,
					data: { custom_id: `daily:2026-01-01:recycle` },
					member: { user: { id: 'u1', username: 'jordan' } },
				}),
			);
			const payload = (await res.json()) as { data?: { embeds: { title: string }[] } };
			expect(payload.data!.embeds[0].title).toMatch(/archive/i);
			expect(db.table('daily_scores')).toHaveLength(0);
		});

		it('returns 500 when D1 fails on a button press', async () => {
			db.nextError = new Error('d1 down');
			const res = await call(
				JSON.stringify({
					type: 3,
					data: { custom_id: `daily:${today}:recycle` },
					member: { user: { id: 'u1', username: 'jordan' } },
				}),
			);
			expect(res.status).toBe(500);
		});

		it('rejects button presses from anonymous interactions with 400', async () => {
			const res = await call(
				JSON.stringify({ type: 3, data: { custom_id: `daily:${today}:recycle` } }),
			);
			expect(res.status).toBe(400);
		});
	});

	it('rate limits past 30 signed command requests per window', async () => {
		// PING short-circuits BEFORE rate limiting (Discord's probe must never
		// be locked out), so hammer a real command body instead.
		const body = JSON.stringify({ type: 2, data: { name: 'well' } });
		let last: Response | undefined;
		for (let i = 0; i < 32; i++) last = await call(body);
		expect(last!.status).toBe(429);
	});

	it('returns 500 when D1 fails on the rate-limit write', async () => {
		db.nextError = new Error('d1 down');
		const res = await call(JSON.stringify({ type: 2, data: { name: 'well' } }));
		expect(res.status).toBe(500);
	});
});
