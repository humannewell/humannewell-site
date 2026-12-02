/**
 * /draw — "draw a card from the well". Static pool, no D1, no state.
 *
 * Marquee lines are verbatim from the site ticker (src/components/Ticker.astro
 * content lives in the Astro pages — kept in sync here by convention; Peggy
 * reviews wording at acceptance). Fortunes are original, warm, and honest:
 * no invented claims, no promises on the org's behalf.
 */

/** Ticker lines, one per card — the brand marquee, verbatim. */
const MARQUEE_LINES = [
	'Dig wells for good ideas.',
	'Fund the weird and worthy.',
	'Ship software with a heartbeat.',
	'Wish well. Do well.',
	'Tech for humans, by humans.',
];

/** Short warm fortunes — no facts claimed, no promises made. */
const FORTUNES = [
	'Something you planted quietly is about to come up.',
	'A small kindness today compounds.',
	'The strange idea you keep circling is the one worth digging.',
	'You are exactly on time for the thing that matters.',
	'Someone is grateful for what you did and hasn’t said so yet.',
	'Make the thing. The well fills one drop at a time.',
	'Go outside. The future is built by people who came back in.',
	'Today is a good day to finish the small thing first.',
];

export interface WellCard {
	/** Brand marquee line — the card face. */
	line: string;
	/** Short warm fortune — the card's message. */
	fortune: string;
}

export const CARD_COUNT = MARQUEE_LINES.length;

/** Deterministic pick by index — exposed for tests. */
export function cardAt(index: number): WellCard {
	return {
		line: MARQUEE_LINES[((index % MARQUEE_LINES.length) + MARQUEE_LINES.length) % MARQUEE_LINES.length],
		fortune: FORTUNES[((index % FORTUNES.length) + FORTUNES.length) % FORTUNES.length],
	};
}

/** Random card, drawn with crypto randomness (Workers-safe). */
export function drawCard(): WellCard {
	const buf = new Uint32Array(1);
	crypto.getRandomValues(buf);
	return cardAt(buf[0]);
}
