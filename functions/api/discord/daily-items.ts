/**
 * /daily — "guess the bin" item pool. Static constants, real disposal facts
 * only. Guidance lines reuse EcoScan's public copy verbatim where it exists
 * (recycling-app src/services/apiService.ts, the /projects/ecoscan page);
 * the rest are general, conservative, widely-documented facts phrased with
 * the municipality disclaimer — never invented specifics.
 */

export type BinAnswer = 'recycle' | 'dropoff' | 'trash';

export interface DailyItem {
	/** Item name as shown in the game. */
	name: string;
	/** The correct bin. */
	answer: BinAnswer;
	/**
	 * Why — EcoScan's guidance verbatim when the app copy covers the item,
	 * otherwise a conservative general fact.
	 */
	explain: string;
}

export const DAILY_ITEMS: DailyItem[] = [
	{
		name: 'Plastic bottle (PET #1)',
		answer: 'recycle',
		explain: 'Rinse clean, remove cap, and place in recycling bin.',
	},
	{
		name: 'Aluminum can',
		answer: 'recycle',
		explain: 'Rinse clean and crush to save space. Highly recyclable!',
	},
	{
		name: 'Glass bottle',
		answer: 'recycle',
		explain: 'Remove lid, rinse clean. Can be recycled infinitely!',
	},
	{
		name: 'Cardboard box (clean, flattened)',
		answer: 'recycle',
		explain: 'Flatten box and place in recycling bin.',
	},
	{
		name: 'Paper (dry)',
		answer: 'recycle',
		explain: 'Keep dry and place in recycling bin.',
	},
	{
		name: 'Pizza box, greasy',
		answer: 'trash',
		explain: 'Cannot be recycled if greasy. Remove clean parts or compost.',
	},
	{
		name: 'Household battery',
		answer: 'dropoff',
		explain:
			'Batteries can spark fires inside curbside trucks — they belong at a special drop-off or battery-collection point, never loose in a bin.',
	},
	{
		name: 'String lights',
		answer: 'dropoff',
		explain:
			'They tangle sorting machines and don’t belong in a curbside bin — drop them at an e-waste or scrap-metal collection point.',
	},
	{
		name: 'Styrofoam cup',
		answer: 'trash',
		explain:
			'Most curbside programs don’t accept foam — it usually lands in general waste.',
	},
	{
		name: 'Disposable coffee cup',
		answer: 'trash',
		explain:
			'The plastic lining usually disqualifies the cup from curbside recycling — trash it unless your program says otherwise.',
	},
];

/**
 * Deterministic daily pick: same item for everyone on the same UTC day.
 * Keyed by "YYYY-MM-DD" — a stable string hash indexes the pool.
 */
export function dailyItem(day: string): DailyItem {
	let h = 0;
	for (let i = 0; i < day.length; i++) h = (h * 31 + day.charCodeAt(i)) >>> 0;
	return DAILY_ITEMS[h % DAILY_ITEMS.length];
}

/** UTC day key "YYYY-MM-DD" for the given epoch ms (defaults to now). */
export function utcDay(now = Date.now()): string {
	return new Date(now).toISOString().slice(0, 10);
}

/** The day before the given "YYYY-MM-DD". */
export function previousDay(day: string): string {
	const d = new Date(`${day}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() - 1);
	return d.toISOString().slice(0, 10);
}
