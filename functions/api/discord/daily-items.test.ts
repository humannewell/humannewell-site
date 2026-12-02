import { describe, expect, it } from 'vitest';
import { DAILY_ITEMS, dailyItem, previousDay, utcDay, type BinAnswer } from './daily-items';

describe('guess-the-bin pool (/daily)', () => {
	it('answers are always one of the three bins', () => {
		for (const item of DAILY_ITEMS) {
			expect(['recycle', 'dropoff', 'trash']).toContain(item.answer satisfies BinAnswer);
			expect(item.name.length).toBeGreaterThan(0);
			expect(item.explain.length).toBeGreaterThan(0);
		}
	});

	it('picks deterministically per day — same day, same item for everyone', () => {
		expect(dailyItem('2026-12-02')).toEqual(dailyItem('2026-12-02'));
		// Distinct days still map into the pool.
		for (const day of ['2026-12-01', '2026-12-02', '2027-01-01']) {
			expect(DAILY_ITEMS).toContain(dailyItem(day));
		}
	});

	it('utcDay and previousDay stay consistent', () => {
		expect(utcDay(Date.UTC(2026, 11, 2, 13))).toBe('2026-12-02');
		expect(previousDay('2026-12-02')).toBe('2026-12-01');
		expect(previousDay('2027-01-01')).toBe('2026-12-31');
	});
});
