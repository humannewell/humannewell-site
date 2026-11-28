/// <reference types="@cloudflare/workers-types" />

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * Verify a Turnstile token against Cloudflare's siteverify endpoint.
 *
 * If `secret` is UNSET we return true — dev mode. Documented contract: in
 * production the TURNSTILE_SECRET binding is always set, so this only ever
 * short-circuits locally.
 *
 * Fail-closed: any fetch or parse error returns false.
 */
export async function verifyTurnstile(
	token: string,
	secret: string | undefined,
	ip: string,
	fetchImpl: FetchLike = globalThis.fetch,
): Promise<boolean> {
	if (!secret) return true;

	try {
		const body = new URLSearchParams({ secret, response: token });
		if (ip && ip !== 'unknown') body.set('remoteip', ip);

		const res = await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
			method: 'POST',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
			body: body.toString(),
		});
		const data = (await res.json()) as { success?: boolean };
		return data.success === true;
	} catch (err) {
		console.error('turnstile verify failed', err);
		return false;
	}
}
