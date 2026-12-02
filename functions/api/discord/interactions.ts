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
import { drawCard } from './cards';
import { commandEmbed, EMBED_COLOR } from './copy';
import { dailyAnswer, dailyPrompt } from './daily';
import { verifyInteraction } from './verify';

interface DiscordUser {
	id?: string;
	username?: string;
}

interface InteractionPayload {
	type?: number;
	data?: { name?: string; custom_id?: string };
	/** guild interactions carry member.user, DM interactions carry user */
	member?: { user?: DiscordUser };
	user?: DiscordUser;
}

function interactionUser(payload: InteractionPayload): DiscordUser {
	return payload.member?.user ?? payload.user ?? {};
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
		const { name } = payload.data;

		// Dynamic commands first — /draw needs randomness, /daily reads streaks.
		if (name === 'draw') {
			const card = drawCard();
			return Response.json({
				type: 4,
				data: {
					embeds: [
						{
							title: 'A card from the well',
							description: `**${card.line}**\n\n${card.fortune}\n\n_run /draw again any time — the well doesn’t run dry_`,
							color: EMBED_COLOR,
						},
					],
				},
			});
		}
		if (name === 'daily') {
			try {
				return Response.json(await dailyPrompt(env.D1_DB, interactionUser(payload).id));
			} catch (err) {
				console.error('daily prompt failed', err);
				return new Response('Internal error', { status: 500 });
			}
		}

		const embed = commandEmbed(name);
		if (embed) {
			return Response.json({ type: 4, data: { embeds: [embed] } });
		}
	}

	// Button presses (component interactions, type 3) — only /daily wires any.
	if (payload.type === 3 && payload.data?.custom_id?.startsWith('daily:')) {
		const user = interactionUser(payload);
		if (!user.id) {
			return new Response('Unknown interaction', { status: 400 });
		}
		try {
			const res = await dailyAnswer(env.D1_DB, payload.data.custom_id, user.id, user.username ?? 'well-visitor');
			return res ?? new Response('Unknown interaction', { status: 400 });
		} catch (err) {
			console.error('daily answer failed', err);
			return new Response('Internal error', { status: 500 });
		}
	}

	return new Response('Unknown interaction', { status: 400 });
}
