/**
 * Envelope helpers for the /api handlers.
 * Success: {ok:true, data} — Failure: {ok:false, error:{code, message}}
 */

export function ok(data: unknown, status = 200): Response {
	return Response.json({ ok: true, data }, { status });
}

export function fail(code: string, message: string, status: number): Response {
	return Response.json({ ok: false, error: { code, message } }, { status });
}
