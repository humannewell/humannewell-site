import { describe, expect, it } from 'vitest';
import { CARD_COUNT, cardAt, drawCard } from './cards';

describe('well cards (/draw)', () => {
	it('draws deterministically by index', () => {
		expect(cardAt(0)).toEqual(cardAt(0));
		expect(cardAt(1)).not.toEqual(cardAt(0));
		// Lines cycle every MARQUEE_LINES.length cards (fortunes cycle on their
		// own pool length, so combos vary).
		expect(cardAt(CARD_COUNT).line).toBe(cardAt(0).line);
	});

	it('drawCard returns a card from the pool on every call', () => {
		for (let i = 0; i < 50; i++) {
			const card = drawCard();
			expect(card.line.length).toBeGreaterThan(0);
			expect(card.fortune.length).toBeGreaterThan(0);
		}
	});

	it('honors the honesty rules (no invented claims)', () => {
		const all = JSON.stringify({ pool: [cardAt(0), cardAt(1), cardAt(2)] });
		expect(all).not.toMatch(/donations? (are|is) (now )?(live|open)/i);
		expect(all).not.toMatch(/501/i);
	});
});
