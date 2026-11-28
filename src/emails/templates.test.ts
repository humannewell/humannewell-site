import { describe, expect, it } from 'vitest';
import {
	COLORWAY_DOTS,
	CONFIRM_SUBJECT,
	HONEST_STATUS_LINE,
	renderConfirmEmail,
	renderShell,
} from './templates';

describe('renderConfirmEmail', () => {
	const { html, text } = renderConfirmEmail('https://humannewell.org/api/newsletter/confirm?token=abc-123');

	it('returns a complete HTML document', () => {
		expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
		expect(html).toContain('<html');
		expect(html).toContain('</html>');
		expect(html).toContain('<body');
	});

	it('escapes the confirm URL in href and visible text', () => {
		const { html: tricky } = renderConfirmEmail('https://humannewell.org/c?token=a&b="x"<y>');
		expect(tricky).toContain('href="https://humannewell.org/c?token=a&amp;b=&quot;x&quot;&lt;y&gt;"');
		expect(tricky).toContain('&amp;b=&quot;x&quot;&lt;y&gt;</a>');
		// The raw unescaped URL must never leak into markup attributes.
		expect(tricky).not.toContain('token=a&b="x"');
	});

	it('carries the plain-text alternative with the raw URL', () => {
		expect(text).toContain('https://humannewell.org/api/newsletter/confirm?token=abc-123');
		expect(text).toContain('This link expires in 24 hours.');
		expect(text).toContain(HONEST_STATUS_LINE);
	});

	it('includes the confirm CTA and expiry note', () => {
		expect(html).toContain('Confirm — dig in');
		expect(html).toContain('This link expires in 24 hours.');
		expect(html).toContain("One click and you're in the loop.");
	});

	it('has all seven colorway dots', () => {
		for (const dot of COLORWAY_DOTS) {
			expect(html).toContain(dot);
		}
	});

	it('uses email-safe markup: table layout, inline styles only, hosted icon', () => {
		expect(html).not.toContain('<style');
		expect(html).not.toContain('class=');
		expect(html).toContain('bgcolor="#04261C"');
		expect(html).toContain('https://humannewell.org/icon-512.png');
		expect(html).toContain('-apple-system');
	});

	it('leaks no undefined anywhere', () => {
		expect(html).not.toContain('undefined');
		expect(text).not.toContain('undefined');
	});

	it('exposes the expected subject line constant', () => {
		expect(CONFIRM_SUBJECT).toBe('Confirm your spot at the well');
	});
});

describe('renderShell', () => {
	it('wraps the given body between header and footer chrome', () => {
		const out = renderShell({ bodyHtml: '<p>INNER-MARK</p>' });
		expect(out).toContain('INNER-MARK');
		expect(out).toContain('humannewell');
		expect(out).toContain('bgcolor="#04261C"');
		expect(out).toContain('background:#14B87A');
	});
});
