import type { Env } from '../_lib/env';

interface TokenRow {
	subscriber_id: number;
	expires_at: string;
}

/**
 * GET /api/newsletter/confirm?token=...
 * Link target, not an API surface: always 302s back to the site with
 * ?subscribed=1 (confirmed) or ?subscribed=0 (bad/expired token).
 *
 * The redirect base is hardcoded (not the request Origin header): Origin is
 * client-controlled on this top-level GET navigation, so trusting it would
 * let a forged link bounce the token response anywhere. Real confirm clicks
 * are top-level GETs, which browsers send without an Origin header anyway —
 * the hardcoded base is what live clicks actually hit.
 */
const SITE_ORIGIN = 'https://humannewell.org';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
	const bad = () => Response.redirect(`${SITE_ORIGIN}/?subscribed=0`, 302);

	const token = new URL(request.url).searchParams.get('token');
	if (!token) return bad();

	try {
		const row = await env.D1_DB.prepare(
			'SELECT subscriber_id, expires_at FROM newsletter_tokens WHERE token = ?',
		)
			.bind(token)
			.first<TokenRow>();

		if (!row || new Date(row.expires_at).getTime() <= Date.now()) return bad();

		await env.D1_DB.prepare('UPDATE subscribers SET verified = 1 WHERE id = ?')
			.bind(row.subscriber_id)
			.run();
		await env.D1_DB.prepare('DELETE FROM newsletter_tokens WHERE token = ?').bind(token).run();

		return Response.redirect(`${SITE_ORIGIN}/?subscribed=1`, 302);
	} catch (err) {
		console.error('newsletter confirm failed', err);
		return bad();
	}
};
