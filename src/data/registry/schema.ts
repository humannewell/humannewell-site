/**
 * Registry seed schema — human-tech rating, Phase 1.
 * The seed.json is committed; edits go through PRs. zod validates at build
 * time (see src/data/registry/registry.test.ts) so pages and the badge
 * endpoint can never disagree with the data.
 *
 * No aggregate numbers: coverage criteria are informational (rubric v0.1 §0).
 * `verified_badge` must equal the hard-gate outcome — asserted at build.
 */
import { z } from 'zod';

export const statusSchema = z.enum(['PASS', 'FAIL', 'N/A', 'UNVERIFIABLE']);

export const hardGateSchema = z.object({
	F1: statusSchema,
	F2: statusSchema,
	F3: statusSchema,
	F4: statusSchema,
});

const coverageKeySchema = z.enum([
	'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12',
	'H1', 'H2', 'H3', 'H4',
]);

export const entrySchema = z
	.object({
		slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'lowercase-hyphen slug'),
		name: z.string().min(1),
		url: z.url(),
		maintainer_org: z.string().min(1),
		license: z.string().min(1).nullable(),
		license_annotation: z.string().nullable(),
		tier: z.string().min(1),
		hard_gate: hardGateSchema,
		verified_badge: z.boolean(),
		coverage: z.partialRecord(coverageKeySchema, statusSchema),
		summary: z.string().min(1),
		notable_evidence: z.array(z.string()),
		stars: z.number().int().nonnegative(),
		scored_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
		rubric_version: z.string().default('0.1'),
		method: z.string().default('manual-web-research'),
	})
	// The badge is the hard gate, mechanically. UNVERIFIABLE on a gate
	// criterion is not a pass — the gate is only satisfied by PASS or a
	// conditional N/A.
	.refine(
		(e) =>
			e.verified_badge ===
			Object.values(e.hard_gate).every((s) => s === 'PASS' || s === 'N/A'),
		{ message: 'verified_badge must equal the F1–F4 hard-gate outcome (PASS or N/A per criterion)' },
	);

export const registrySchema = z.array(entrySchema);

export type RegistryEntry = z.infer<typeof entrySchema>;
export type Status = z.infer<typeof statusSchema>;
