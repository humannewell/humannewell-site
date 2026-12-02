/**
 * Registry display helpers — text-first, never color- or icon-alone.
 * A fail is a normal rendering of this directory, not an error state.
 */
import type { RegistryEntry, Status } from './schema';

export const STATUS_DISPLAY: Record<Status, { word: string; glyph: string }> = {
	PASS: { word: 'Pass', glyph: '✓' },
	FAIL: { word: 'Not met', glyph: '✗' },
	'N/A': { word: 'N/A', glyph: '—' },
	UNVERIFIABLE: { word: 'Unverifiable', glyph: '?' },
};

export const CRITERION_NAMES: Record<string, string> = {
	F1: 'License declared',
	F2: 'Telemetry inventory declared',
	F3: 'No undeclared trackers',
	F4: 'Telemetry opt-out documented',
	F5: 'Data export affordance',
	F6: 'Data ownership statement',
	F7: 'Offline capability',
	F8: 'Documentation exists',
	F9: 'Security policy',
	F10: 'Maintained',
	F11: 'Release integrity pathway',
	F12: 'Accessibility (static subset)',
	H1: 'AI features disclosed',
	H2: 'Override controls documented',
	H3: 'Stop/interrupt control documented',
	H4: 'Capabilities & limitations documented',
};

export const HARD_GATE_KEYS = ['F1', 'F2', 'F3', 'F4'] as const;

/** Stamp state derives from verified_badge (schema asserts it equals the gate). */
export function stampFor(entry: RegistryEntry): {
	label: string;
	detail: string;
	className: string;
} {
	if (entry.verified_badge) {
		return {
			label: 'Verified',
			detail: 'hard gate passed — license truth and telemetry truth hold.',
			className: 'stamp--verified',
		};
	}
	return {
		label: 'Not verified',
		detail: 'hard gate not met.',
		className: 'stamp--notverified',
	};
}

export function gateFailedOn(entry: RegistryEntry): string[] {
	return HARD_GATE_KEYS.filter(
		(k) => entry.hard_gate[k] !== 'PASS' && entry.hard_gate[k] !== 'N/A',
	);
}
