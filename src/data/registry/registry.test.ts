import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { registrySchema } from './schema';

const seedPath = fileURLToPath(new URL('./seed.json', import.meta.url));

describe('registry seed', () => {
	const seed = registrySchema.parse(JSON.parse(readFileSync(seedPath, 'utf-8')));

	it('validates every entry against the schema', () => {
		// parse above throws on any violation
		expect(seed.length).toBeGreaterThan(0);
	});

	it('has unique slugs', () => {
		const slugs = seed.map((e) => e.slug);
		expect(new Set(slugs).size).toBe(slugs.length);
	});
});
