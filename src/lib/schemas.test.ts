import { describe, expect, it } from 'vitest';
import {
	careerRoles,
	careersSchema,
	contactSchema,
	donateSchema,
	intakeSchema,
	newsletterSchema,
} from './schemas';

describe('contactSchema', () => {
	const valid = {
		name: 'Jordan',
		email: 'jordan@example.org',
		message: 'Just saying hello from the contact form.',
	};

	it('accepts a valid payload', () => {
		expect(contactSchema.safeParse(valid).success).toBe(true);
	});

	it('rejects an empty name', () => {
		expect(contactSchema.safeParse({ ...valid, name: '' }).success).toBe(false);
	});

	it('rejects a name over 120 chars', () => {
		expect(contactSchema.safeParse({ ...valid, name: 'a'.repeat(121) }).success).toBe(false);
	});

	it('rejects a bad email', () => {
		expect(contactSchema.safeParse({ ...valid, email: 'not-an-email' }).success).toBe(false);
	});

	it('rejects a short message', () => {
		expect(contactSchema.safeParse({ ...valid, message: 'hi' }).success).toBe(false);
	});

	it('rejects a message over 4000 chars', () => {
		expect(contactSchema.safeParse({ ...valid, message: 'a'.repeat(4001) }).success).toBe(false);
	});
});

describe('newsletterSchema', () => {
	it('accepts a valid email', () => {
		expect(newsletterSchema.safeParse({ email: 'a@b.co' }).success).toBe(true);
	});

	it('rejects a bad email', () => {
		expect(newsletterSchema.safeParse({ email: 'nope' }).success).toBe(false);
	});

	it('rejects missing email', () => {
		expect(newsletterSchema.safeParse({}).success).toBe(false);
	});
});

describe('intakeSchema', () => {
	const valid = {
		name: 'Jordan',
		email: 'jordan@example.org',
		category: 'project',
		summary: 'A strange and worthy idea, described in enough detail.',
	};

	it('accepts a minimal valid payload (optional fields omitted)', () => {
		expect(intakeSchema.safeParse(valid).success).toBe(true);
	});

	it('accepts all optional fields', () => {
		expect(
			intakeSchema.safeParse({
				...valid,
				org: 'Humannewell',
				fundingAmount: '$10,000',
				links: 'https://example.org',
			}).success,
		).toBe(true);
	});

	it('rejects a category outside the enum', () => {
		expect(intakeSchema.safeParse({ ...valid, category: 'spam' }).success).toBe(false);
	});

	it('rejects a short summary', () => {
		expect(intakeSchema.safeParse({ ...valid, summary: 'too short' }).success).toBe(false);
	});

	it('rejects a summary over 6000 chars', () => {
		expect(intakeSchema.safeParse({ ...valid, summary: 'a'.repeat(6001) }).success).toBe(false);
	});

	it('rejects an org over 160 chars', () => {
		expect(intakeSchema.safeParse({ ...valid, org: 'a'.repeat(161) }).success).toBe(false);
	});

	it('rejects a fundingAmount over 40 chars', () => {
		expect(intakeSchema.safeParse({ ...valid, fundingAmount: 'a'.repeat(41) }).success).toBe(false);
	});

	it('rejects links over 2000 chars', () => {
		expect(intakeSchema.safeParse({ ...valid, links: 'a'.repeat(2001) }).success).toBe(false);
	});
});

describe('donateSchema', () => {
	it('accepts a one-time donation of $5', () => {
		expect(donateSchema.safeParse({ amountCents: 500, mode: 'one-time' }).success).toBe(true);
	});

	it('accepts a monthly donation of $1 (floor)', () => {
		expect(donateSchema.safeParse({ amountCents: 100, mode: 'monthly' }).success).toBe(true);
	});

	it('accepts the $10,000 ceiling', () => {
		expect(donateSchema.safeParse({ amountCents: 1_000_000, mode: 'one-time' }).success).toBe(true);
	});

	it('rejects below the floor', () => {
		expect(donateSchema.safeParse({ amountCents: 99, mode: 'one-time' }).success).toBe(false);
	});

	it('rejects above the ceiling', () => {
		expect(donateSchema.safeParse({ amountCents: 1_000_001, mode: 'monthly' }).success).toBe(false);
	});

	it('rejects non-integer cents', () => {
		expect(donateSchema.safeParse({ amountCents: 100.5, mode: 'one-time' }).success).toBe(false);
	});

	it('rejects a bad mode', () => {
		expect(donateSchema.safeParse({ amountCents: 500, mode: 'weekly' }).success).toBe(false);
	});
});

describe('careersSchema', () => {
	it('accepts a valid application', () => {
		const parsed = careersSchema.safeParse({
			role: 'engineering',
			name: 'Jordan',
			email: 'jordan@example.com',
			why: 'I want to help build the well and this is long enough.',
		});
		expect(parsed.success).toBe(true);
	});

	it('rejects a role outside the enum', () => {
		const parsed = careersSchema.safeParse({
			role: 'ceo', name: 'X', email: 'x@example.com', why: 'This is long enough to pass.',
		});
		expect(parsed.success).toBe(false);
	});

	it('requires why >= 20 chars', () => {
		const parsed = careersSchema.safeParse({
			role: 'art', name: 'X', email: 'x@example.com', why: 'too short',
		});
		expect(parsed.success).toBe(false);
	});

	it('links is optional', () => {
		const parsed = careersSchema.safeParse({
			role: 'council', name: 'X', email: 'x@example.com', why: 'This is long enough to pass.',
		});
		expect(parsed.success).toBe(true);
	});

	it('rejects a why over 6000 chars', () => {
		const parsed = careersSchema.safeParse({
			role: 'engineering', name: 'X', email: 'x@example.com', why: 'a'.repeat(6001),
		});
		expect(parsed.success).toBe(false);
	});

	it('rejects links over 2000 chars', () => {
		const parsed = careersSchema.safeParse({
			role: 'marketing', name: 'X', email: 'x@example.com',
			why: 'This is long enough to pass.',
			links: 'a'.repeat(2001),
		});
		expect(parsed.success).toBe(false);
	});

	it('rejects a bad email', () => {
		const parsed = careersSchema.safeParse({
			role: 'other', name: 'X', email: 'not-an-email', why: 'This is long enough to pass.',
		});
		expect(parsed.success).toBe(false);
	});

	it('careerRoles has exactly the 8 cards on the page, council first, other last', () => {
		expect(careerRoles).toEqual([
			'council',
			'engineering',
			'art',
			'marketing',
			'research',
			'writing',
			'community',
			'other',
		]);
	});
});
