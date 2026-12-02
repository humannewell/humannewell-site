/**
 * Static slash-command copy for HumanNewellBot.
 *
 * Sources of truth:
 *   - src/content/copy.ts (site mission/EcoScan lines — imported, not duplicated)
 *   - src/lib/links.ts (off-site URLs)
 *   - src/design/tokens.ts (emerald heart = embed color)
 *
 * Discord-specific copy (FAQ answers, server map) is DRAFTED from real site
 * copy. The 5 FAQs mirror the #faq pinned card in the community Discord;
 * Peggy corrects wording at the ticket #5569 acceptance review. Nothing here
 * invents facts — honesty rules from PROJECT.md are binding.
 */
import { colorways } from '../../../src/design/tokens';
import { home } from '../../../src/content/copy';
import { discordInviteUrl } from '../../../src/lib/links';

export interface CommandEmbed {
	title: string;
	description: string;
	color: number;
	fields?: { name: string; value: string }[];
}

const COLOR = parseInt(colorways.emerald.heart.slice(1), 16);

/** Shared embed color (emerald heart) — used by the dynamic commands too. */
export const EMBED_COLOR = COLOR;

/** Server map: drafted from the known channel structure — Peggy reviews. */
const SERVER_MAP = [
	'#faq — the five honest answers',
	'#workshop — strange & worthy pitches (forum)',
	'humannewell.org — the whole story',
].join('\n');

const FAQ_FIELDS: { name: string; value: string }[] = [
	{
		name: 'What is humannewell?',
		value: home.mission.body,
	},
	{
		name: 'How do I pitch an idea?',
		value:
			'Post it in the #workshop forum, or use /pitch. Strange & worthy beats polished — the grant fund opens the moment the well fills.',
	},
	{
		name: 'Can I donate?',
		value:
			'Not yet — donations aren\'t live. The /donate page shows the honest current state. When giving opens, it builds the fund behind open tools, small grants, and initiatives like EcoScan.',
	},
	{
		name: 'What is EcoScan?',
		value: `${home.ecoscan.body} In development — no launch date promised. Early web preview: https://humannewell.github.io/recycling-app/`,
	},
	{
		name: 'Are you a registered nonprofit?',
		value:
			'Not yet, honestly. The org has no nonprofit status today, and we won\'t make charitable-status or giving promises until the paperwork is real.',
	},
];

const EMBEDS: Record<string, CommandEmbed> = {
	well: {
		title: 'A new well for humans.',
		description: `${home.mission.body}\n\n**Where we dig**\n${home.focus.areas
			.map((a) => `**${a.title}** — ${a.blurb}`)
			.join('\n')}\n\n**Server map**\n${SERVER_MAP}`,
		color: COLOR,
	},
	faq: {
		title: 'FAQ',
		description: 'The five honest answers.',
		color: COLOR,
		fields: FAQ_FIELDS,
	},
	ecoscan: {
		title: 'EcoScan',
		description: `${home.ecoscan.body}\n\nStatus: in development — no launch date promised.\nEarly web preview: https://humannewell.github.io/recycling-app/`,
		color: COLOR,
	},
	invite: {
		title: 'Bring a friend',
		description: `Permanent invite: ${discordInviteUrl}\nSite: https://humannewell.org`,
		color: COLOR,
	},
	pitch: {
		title: 'Pitch us something strange & worthy',
		description:
			'Drop it in the #workshop forum here, or through the form: https://humannewell.org/get-involved\nPrefer email? hello@humannewell.org — the inbox is open.',
		color: COLOR,
	},
};

/**
 * All registered slash commands. `draw` and `daily` are dynamic (random card,
 * per-day game state) and are dispatched in interactions.ts — they have no
 * static embed here.
 */
export const COMMAND_NAMES = [...Object.keys(EMBEDS), 'draw', 'daily'];

export function commandEmbed(name: string): CommandEmbed | undefined {
	return EMBEDS[name];
}

export function allCopyJson(): string {
	return JSON.stringify(EMBEDS);
}
