/**
 * humannewell.org — single source of site copy.
 *
 * Register: snappy, well-punned, plain-spoken warm.
 * Hard rules baked in here:
 *   - no corporate filler ("Empowering X through Y" and friends)
 *   - no invented claims or numbers — stats stay honest until real
 * Other pages extend this file; nothing renders copy that bypasses it.
 */

export interface FocusArea {
	/** zero-padded display index, e.g. "01" */
	number: string;
	title: string;
	blurb: string;
}

export interface CtaLink {
	label: string;
	href: string;
}

export const siteMeta = {
	homeTitle: 'humannewell — A new well for humans.',
	homeDescription:
		'humannewell exists to fund and build tech for the betterment of humans. Wish well. Do well.',
	aboutTitle: 'About — humannewell',
	aboutDescription:
		'Who humannewell is, what we do, and what we honestly do not do yet.',
	licenseTitle: 'License — humannewell',
	licenseDescription:
		'humannewell ships under BUSL 1.1 — source-available, not open source yet. What you can do, what you can’t yet, and when it goes MIT.',
} as const;

export const home = {
	hero: {
		headline: 'A new well for humans.',
		sub: 'humannewell exists to fund and build tech for the betterment of humans. Wish well. Do well.',
		primaryCta: { label: 'Dig in →', href: '/get-involved' } satisfies CtaLink,
		secondaryCta: { label: 'Donate', href: '/donate' } satisfies CtaLink,
	},

	mission: {
		kicker: 'Why a well?',
		body: 'We find the places where technology is failing ordinary people — and we dig in. Grants, tools, and shipped software for the humans the future keeps forgetting. That’s the well: community-funded tech innovation that gives people a new place to draw from.',
	},

	focus: {
		kicker: 'Where we dig',
		areas: [
			{
				number: '01',
				title: 'Open tools',
				blurb:
					'Software the public keeps. Built in the open, licensed so it stays yours long after we’re out of the picture.',
			},
			{
				number: '02',
				title: 'Strange & worthy',
				blurb:
					'A grant fund for unobvious ideas — the kind that don’t fit a pitch deck but fit a gut feeling. It opens the moment the well fills.',
			},
			{
				number: '03',
				title: 'Human infrastructure',
				blurb:
					'Initiatives that make tech serve people, full stop. First up: recycling, via EcoScan.',
			},
		] satisfies FocusArea[],
	},

	ecoscan: {
		kicker: 'The first drop from the well',
		title: 'EcoScan',
		body: 'EcoScan is a mobile app that scans everyday items and tells you how to recycle or dispose of them. AI does the identifying; you do the tossing. It’s our first shipped initiative — built in-house, from the well outward.',
		cta: { label: 'See EcoScan →', href: '/projects/ecoscan' } satisfies CtaLink,
	},

	stats: {
		kicker: 'The numbers',
		honestLine:
			'Numbers soon. The well is new — real stats land as the first initiatives report.',
	},

	donate: {
		headline: 'Wish well. Do well.',
		body: 'Add to the well. Support builds the fund behind open tools, small grants, and human-first initiatives like EcoScan.',
		cta: { label: 'Donate', href: '/donate' } satisfies CtaLink,
	},
} as const;

export const about = {
	lede: 'humannewell exists to fund and build technology for the betterment of humans. This page is the honest version of who we are.',

	new: {
		headline: 'We’re new.',
		body: 'No decade of history. No big numbers. Just a mission, a plan, and one shipped initiative. We’d rather show you real work than a grand origin story.',
	},

	story: {
		kicker: 'Why a well?',
		paragraphs: [
			'Technology keeps promising people a better world — and keeps forgetting to deliver it to the people who need it most. humannewell started as a response to that gap: find where tech fails ordinary people, then dig in.',
			'The name is the mission. A well is something a community builds together and everyone draws from. That’s what we want technology to be — shared infrastructure for humans, funded by humans.',
		],
	},

	does: {
		kicker: 'What we do',
		items: [
			'Build open tools — software the public keeps.',
			'Fill a grant fund for strange & worthy ideas — it opens with our first donations.',
			'Run human infrastructure initiatives, starting with recycling and EcoScan.',
		],
	},

	doesnt: {
		kicker: 'What we don’t do yet',
		items: [
			'We don’t have a track record — the org is young.',
			'We don’t publish stats we can’t back. Numbers land when they’re real.',
			'We don’t promise outcomes before we’ve shipped them.',
		],
	},

	contact: {
		headline: 'Say hello',
		body: 'Questions, ideas, or a strange & worthy pitch of your own — the inbox is open.',
		email: 'hello@humannewell.org',
		cta: { label: 'Dig in →', href: '/get-involved' } satisfies CtaLink,
	},
} as const;

export const license = {
	lede: 'Everything we ship lives in public at github.com/humannewell. The license is Business Source License 1.1 — source-available, not open source yet. Here is exactly what that means, no fine-print surprises.',

	can: {
		kicker: 'What you can do',
		items: [
			'Use the code in production for anything noncommercial — charities, schools, research, government: explicitly granted.',
			'Copy it, modify it, redistribute it.',
			'Learn from it, fork it, build on it.',
		],
	},

	cant: {
		kicker: 'What you can’t do yet',
		items: [
			'Use it commercially — that takes a separate written license from us.',
			'Call it open source — BUSL 1.1 isn’t OSI-approved, and we won’t pretend otherwise.',
		],
	},

	fineprint: {
		kicker: 'The fine print',
		paragraphs: [
			'Licensor: Jordan Newell. The licensed work is the humannewell-site source code, documentation, and bundled assets.',
			'The Change Date is December 2, 2030 — or four years after each version’s first public release, whichever comes first. On that date the code goes MIT, for real and forever. Each version’s clock runs separately.',
			'Need a commercial license sooner, or an exception? Ask. We say yes to anything that fits the mission.',
		],
	},

	contact: {
		headline: 'License questions',
		body: 'Commercial use, an exception, or a plain-language walkthrough — email us. Humans read this inbox.',
		email: 'hello@humannewell.org',
		cta: {
			label: 'Read the full license →',
			href: 'https://github.com/humannewell/humannewell-site/blob/main/LICENSE.txt',
		} satisfies CtaLink,
	},
} as const;
