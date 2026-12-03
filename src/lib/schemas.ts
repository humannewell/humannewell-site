/**
 * Shared zod schemas — single source of truth for all form endpoints.
 * Imported by BOTH the client form scripts and the server API routes
 * (/api/contact, /api/newsletter, /api/intake, /api/donate).
 */
import { z } from 'zod';

export const contactSchema = z.object({
	name: z.string().min(1, 'Name is required.').max(120, 'Name must be 120 characters or fewer.'),
	email: z.email('Please enter a valid email address.'),
	message: z
		.string()
		.min(10, 'Message must be at least 10 characters.')
		.max(4000, 'Message must be 4000 characters or fewer.'),
});

export const newsletterSchema = z.object({
	email: z.email('Please enter a valid email address.'),
});

export const intakeCategories = ['project', 'funding', 'partnership', 'other'] as const;

export const intakeSchema = z.object({
	name: z.string().min(1, 'Name is required.').max(120, 'Name must be 120 characters or fewer.'),
	email: z.email('Please enter a valid email address.'),
	org: z.string().max(160, 'Organization must be 160 characters or fewer.').optional(),
	category: z.enum(intakeCategories),
	summary: z
		.string()
		.min(20, 'Tell us a bit more — at least 20 characters.')
		.max(6000, 'Summary must be 6000 characters or fewer.'),
	fundingAmount: z.string().max(40, 'Funding amount must be 40 characters or fewer.').optional(),
	links: z.string().max(2000, 'Links must be 2000 characters or fewer.').optional(),
});

export const donateSchema = z.object({
	amountCents: z
		.number()
		.int('Amount must be a whole number of cents.')
		.min(100, 'Minimum donation is $1.')
		.max(1_000_000, 'Maximum donation is $10,000.'),
	mode: z.enum(['one-time', 'monthly']),
});

export type ContactInput = z.infer<typeof contactSchema>;
export type NewsletterInput = z.infer<typeof newsletterSchema>;
export type IntakeCategory = z.infer<typeof intakeSchema>['category'];
export type IntakeInput = z.infer<typeof intakeSchema>;
export type DonateInput = z.infer<typeof donateSchema>;

export const careerRoles = [
	'council',
	'engineering',
	'art',
	'marketing',
	'research',
	'writing',
	'community',
	'other',
] as const;

// Single source for humanized role labels — the careers page's role cards
// and ApplicationForm's select both consume this, so the two never drift.
export const careerRoleLabels = {
	council: 'Founding Council',
	engineering: 'Engineering',
	art: 'Art & Design',
	marketing: 'Marketing & Comms',
	research: 'Research',
	writing: 'Writing & Docs',
	community: 'Community',
	other: 'Everything Else',
} as const;

export const careersSchema = z.object({
	role: z.enum(careerRoles),
	name: z.string().min(1, 'Name is required.').max(120, 'Name must be 120 characters or fewer.'),
	email: z.email('Please enter a valid email address.'),
	links: z.string().max(2000, 'Links must be 2000 characters or fewer.').optional(),
	why: z
		.string()
		.min(20, 'Tell us a bit more — at least 20 characters.')
		.max(6000, 'Why must be 6000 characters or fewer.'),
});

export type CareerRole = z.infer<typeof careersSchema>['role'];
export type CareersInput = z.infer<typeof careersSchema>;
