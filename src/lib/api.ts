/**
 * Typed fetch wrapper for the site's JSON envelope API.
 *
 * Contract (matches CF Pages Functions endpoints):
 *   success -> { ok: true, data: ... }
 *   error   -> { ok: false, error: { code, message } }
 *
 * Server error codes: 'invalid' (400) | 'duplicate' (409) |
 * 'rate_limited' (429) | 'donations_disabled' (503).
 * Client-side codes: 'network' (fetch threw) | 'bad_response' (non-JSON body).
 */

export type ApiErrorCode =
	| 'invalid'
	| 'duplicate'
	| 'rate_limited'
	| 'donations_disabled'
	| 'network'
	| 'bad_response';

export interface ApiError {
	code: ApiErrorCode;
	message: string;
}

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };

interface Envelope<T> {
	ok: boolean;
	data?: T;
	error?: { code?: string; message?: string };
}

const KNOWN_CODES: readonly ApiErrorCode[] = [
	'invalid',
	'duplicate',
	'rate_limited',
	'donations_disabled',
	'network',
	'bad_response',
];

function coerceErrorCode(code: unknown): ApiErrorCode {
	return typeof code === 'string' && (KNOWN_CODES as readonly string[]).includes(code)
		? (code as ApiErrorCode)
		: 'invalid';
}

/**
 * POST `body` as JSON to `path` and parse the envelope response.
 * Never throws — network and parse failures come back as `{ ok: false }`.
 */
export async function apiPost<T>(path: string, body: unknown): Promise<ApiResult<T>> {
	let res: Response;
	try {
		res = await fetch(path, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(body),
		});
	} catch {
		return {
			ok: false,
			error: { code: 'network', message: 'Network error. Please try again.' },
		};
	}

	let parsed: unknown;
	try {
		parsed = await res.json();
	} catch {
		return {
			ok: false,
			error: {
				code: res.ok ? 'bad_response' : 'invalid',
				message: 'Something went wrong. Please try again.',
			},
		};
	}

	const envelope = parsed as Envelope<T>;
	if (res.ok && envelope?.ok === true) {
		return { ok: true, data: envelope.data as T };
	}

	return {
		ok: false,
		error: {
			code: coerceErrorCode(envelope?.error?.code),
			message:
				typeof envelope?.error?.message === 'string' && envelope.error.message.length > 0
					? envelope.error.message
					: 'Something went wrong. Please try again.',
		},
	};
}
