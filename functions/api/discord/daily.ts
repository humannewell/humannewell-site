/**
 * /daily — "guess the bin" game logic. One EcoScan item per UTC day, three
 * buttons (type 3 components), D1-backed per-user streaks + a leaderboard.
 *
 * Honesty rules (binding, from PROJECT.md):
 *   - real disposal facts only, drawn from EcoScan's public copy
 *     (see daily-items.ts) with the municipality disclaimer attached
 *   - one guess per day, recorded plainly; streaks break on a miss
 *   - no invented stats anywhere in the copy
 */
import { EMBED_COLOR, type CommandEmbed } from './copy';
import { dailyItem, previousDay, utcDay, type BinAnswer } from './daily-items';

interface DailyRow {
	user_id: string;
	username: string;
	current_streak: number;
	best_streak: number;
	guess_total: number;
	correct_total: number;
	last_day: string;
}

interface DailyDb {
	prepare(sql: string): { bind(...args: unknown[]): { run(): Promise<unknown>; first<T>(): Promise<T | null>; all<T>(): Promise<{ results: T[] }> } };
}

const ANSWER_LABELS: Record<BinAnswer, string> = {
	recycle: 'Recycle',
	dropoff: 'Special drop-off',
	trash: 'Trash',
};

const DISCLAIMER =
	'General guidance from EcoScan — every municipality takes different materials, so check your local rules.';

function streakLine(row: DailyRow | null): string {
	if (!row || row.guess_total === 0) return '0 — play today’s card to start one.';
	return `${row.current_streak} (best: ${row.best_streak} across ${row.guess_total} played)`;
}

/** The /daily prompt: today's item + the three bins as buttons. */
export async function dailyPrompt(db: DailyDb, userId: string | undefined) {
	const day = utcDay();
	const item = dailyItem(day);

	let streak = '0 — play today’s card to start one.';
	if (userId) {
		const row = await db
			.prepare('SELECT current_streak, best_streak, guess_total FROM daily_scores WHERE user_id = ?')
			.bind(userId)
			.first<{ current_streak: number; best_streak: number; guess_total: number }>();
		if (row) {
			streak = `${row.current_streak} (best: ${row.best_streak} across ${row.guess_total} played)`;
		}
	}

	const embed: CommandEmbed = {
		title: 'Guess the bin',
		description: [
			`Today’s item: **${item.name}**`,
			'Recycle, special drop-off, or trash — where does it go?',
			`Your streak: ${streak}`,
			`One guess per day. A miss breaks the streak.\n\n${DISCLAIMER}`,
		].join('\n\n'),
		color: EMBED_COLOR,
	};

	const components = [
		{
			type: 1,
			components: (Object.keys(ANSWER_LABELS) as BinAnswer[]).map((answer) => ({
				type: 2,
				style: 2,
				label: ANSWER_LABELS[answer],
				custom_id: `daily:${day}:${answer}`,
			})),
		},
	];

	return { type: 4, data: { embeds: [embed], components } };
}

/** A type-3 button press on a /daily card. */
export async function dailyAnswer(db: DailyDb, customId: string, userId: string, username: string) {
	const [, day, choiceRaw] = customId.split(':');
	const choice = choiceRaw as BinAnswer;
	if (!(choice in ANSWER_LABELS) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) {
		return null;
	}

	const today = utcDay();
	const ephemeral = (embed: CommandEmbed) =>
		Response.json({ type: 4, data: { embeds: [embed], flags: 64 } });

	// Old cards answer for free but never touch the ledger — today's game is
	// the only one that counts.
	if (day !== today) {
		return ephemeral({
			title: 'That card’s in the archive',
			description: `The card you tapped was ${day}. Today’s game is fresh — run /daily.`,
			color: EMBED_COLOR,
		});
	}

	const item = dailyItem(today);
	const existing = await db
		.prepare('SELECT username, current_streak, best_streak, guess_total, correct_total, last_day FROM daily_scores WHERE user_id = ?')
		.bind(userId)
		.first<DailyRow>();

	if (existing && existing.last_day === today) {
		return ephemeral({
			title: 'One guess a day',
			description: `You already played ${today} — your streak is ${existing.current_streak} (best: ${existing.best_streak}). Come back tomorrow.`,
			color: EMBED_COLOR,
		});
	}

	const correct = choice === item.answer;
	const carried = existing && existing.last_day === previousDay(today) ? existing.current_streak : 0;
	const currentStreak = correct ? carried + 1 : 0;
	const bestStreak = Math.max(existing?.best_streak ?? 0, currentStreak);
	const guessTotal = (existing?.guess_total ?? 0) + 1;
	const correctTotal = (existing?.correct_total ?? 0) + (correct ? 1 : 0);

	if (existing) {
		await db
			.prepare(
				'UPDATE daily_scores SET username = ?, current_streak = ?, best_streak = ?, guess_total = ?, correct_total = ?, last_day = ? WHERE user_id = ?',
			)
			.bind(username, currentStreak, bestStreak, guessTotal, correctTotal, today, userId)
			.run();
	} else {
		await db
			.prepare(
				'INSERT INTO daily_scores (user_id, username, current_streak, best_streak, guess_total, correct_total, last_day) VALUES (?, ?, ?, ?, ?, ?, ?)',
			)
			.bind(userId, username, currentStreak, bestStreak, guessTotal, correctTotal, today)
			.run();
	}

	const verdict = correct
		? `Correct — **${ANSWER_LABELS[item.answer]}**. ${item.explain}`
		: `Not this bin. **${item.name}** goes to **${ANSWER_LABELS[item.answer]}**: ${item.explain}`;
	const streakNote = correct
		? currentStreak > 1
			? `Streak: **${currentStreak}**.`
			: 'Streak started.'
		: 'Streak broken.';

	const top = await db
		.prepare('SELECT username, best_streak FROM daily_scores WHERE best_streak > 0 ORDER BY best_streak DESC LIMIT 5')
		.bind()
		.all<{ username: string; best_streak: number }>();

	const board = top.results.length
		? `\n\n**Top streaks**\n${top.results
				.map((r, i) => `${i + 1}. ${r.username} — ${r.best_streak}`)
				.join('\n')}`
		: '';

	return ephemeral({
		title: correct ? 'Right bin.' : 'Wrong bin.',
		description: `${verdict}\n\n${streakNote} Best: ${bestStreak}. ${DISCLAIMER}${board}`,
		color: EMBED_COLOR,
	});
}
