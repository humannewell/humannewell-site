/**
 * POST /api/discord/interactions — Discord Interactions Endpoint URL for
 * HumanNewellBot (ticket #5569).
 *
 * Zero agents, zero persistent processes, no LLM: Ed25519-verified requests
 * from Discord get static, real-site-copy answers. PING → {"type":1}.
 * Signature check happens BEFORE anything touches D1; PING answers before
 * rate-limiting so Discord's endpoint probe can't be locked out.
 *
 * Responses are raw Discord interaction payloads — NOT the {ok:true} API
 * envelope used by the human-facing routes.
 */
import { getClientIp, type Env } from '../_lib/env';
import { rateLimit } from '../_lib/ratelimit';
import { commandEmbed } from './copy';
import { verifyInteraction } from './verify';

interface InteractionPayload {
	type?: number;
	data?: { name?: string };
}

export const onRequestPost: PagesFunction<Env> = ({ request, env }) =>
	handleInteraction(request, env);

export async function handleInteraction(request: Request, env: Env): Promise<Response> {
	const rawBody = await request.text();

	if (!(await verifyInteraction(request, rawBody, env.DISCORD_PUBLIC_KEY))) {
		return new Response('Unauthorized', { status: 401 });
	}

	let payload: InteractionPayload;
	try {
		payload = JSON.parse(rawBody) as InteractionPayload;
	} catch {
		return new Response('Invalid payload', { status: 400 });
	}

	if (payload.type === 1) {
		return Response.json({ type: 1 });
	}

	let allowed: boolean;
	try {
		allowed = await rateLimit(env, getClientIp(request));
	} catch (err) {
		console.error('discord interactions rate limit failed', err);
		return new Response('Internal error', { status: 500 });
	}
	if (!allowed) {
		return new Response('Too many requests', { status: 429 });
	}

	if (payload.type === 2 && payload.data?.name) {
		const embed = commandEmbed(payload.data.name);
		if (embed) {
			return Response.json({ type: 4, data: { embeds: [embed] } });
		}
	}

	return new Response('Unknown interaction', { status: 400 });
}
