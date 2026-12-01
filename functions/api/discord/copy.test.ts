import { describe, expect, it } from 'vitest';
import { COMMAND_NAMES, commandEmbed, allCopyJson } from './copy';

describe('discord command copy', () => {
	it('registers exactly the five v1 commands', () => {
		expect([...COMMAND_NAMES].sort()).toEqual(['ecoscan', 'faq', 'invite', 'pitch', 'well']);
	});

	it('returns an embed for every registered command and nothing else', () => {
		for (const name of COMMAND_NAMES) {
			expect(commandEmbed(name)).toBeDefined();
		}
		expect(commandEmbed('nonsense')).toBeUndefined();
		expect(commandEmbed('')).toBeUndefined();
	});

	it('stays inside discord embed limits', () => {
		for (const name of COMMAND_NAMES) {
			const embed = commandEmbed(name)!;
			expect(embed.title!.length).toBeLessThanOrEqual(256);
			expect(embed.description!.length).toBeLessThanOrEqual(4096);
			for (const f of embed.fields ?? []) {
				expect(f.name.length).toBeLessThanOrEqual(256);
				expect(f.value.length).toBeLessThanOrEqual(1024);
			}
		}
	});

	it('honors the honesty rules (binding, from PROJECT.md)', () => {
		const all = allCopyJson();
		expect(all).not.toMatch(/501/i);
		expect(all).not.toMatch(/tax.?deduct/i);
		expect(all).not.toMatch(/donations? (are|is) (now )?(live|open)/i);
		expect(all).not.toMatch(/thousands|hundreds of|millions/i);
	});

	it('ecoscan says in-development with no launch date promised', () => {
		const e = commandEmbed('ecoscan')!;
		expect(e.description).toMatch(/in development/i);
		expect(e.description).toMatch(/no launch date/i);
	});

	it('invite carries the permanent invite url', () => {
		expect(commandEmbed('invite')!.description).toContain('discord.gg/jBcRxeXfPT');
	});
});
