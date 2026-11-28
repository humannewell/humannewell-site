type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * Fire a notification to an ntfy endpoint. Best-effort by design: any failure
 * is caught and logged, never propagated — a dead ntfy must never 500 a form.
 * If `url` is unset this is a no-op.
 */
export async function notifyNtfy(
	url: string | undefined,
	title: string,
	message: string,
	fetchImpl: FetchLike = globalThis.fetch,
): Promise<void> {
	if (!url) return;

	try {
		const topic = new URL(url).pathname.replace(/^\/+/, '');
		await fetchImpl(url, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ topic, title, message }),
		});
	} catch (err) {
		console.error('ntfy notification failed', err);
	}
}
