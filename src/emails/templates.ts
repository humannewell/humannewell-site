/**
 * Newsletter confirm email — "Warm Civic Pop" email-safe markup.
 *
 * Email-client constraints honored here: table-based layout, ALL styles inline
 * (Gmail/Outlook strip <style>), bgcolor attributes alongside inline styles,
 * web-safe font stack only (no webfonts), max-width 560px. Thick borders carry
 * the slab look — box-shadows are unreliable in Outlook, so we lean on the
 * 3px ground border instead.
 */

const GROUND = '#04261C';
const PAPER = '#FFFFFF';
const FIELD = '#E8FBF2';
const EMERALD = '#14B87A';
const AMBER = '#FFB020';
const MUTED = '#5B7A6E';

const FONT_STACK = "-apple-system, 'Segoe UI', Roboto, Arial, sans-serif";

/** The seven approved colorway dots (order matches the site footer). */
export const COLORWAY_DOTS = ['#E5583E', '#14B87A', '#2A7DE1', '#FF7A1A', '#1FA8A8', '#FF4FA3', '#9157FF'] as const;

export const HONEST_STATUS_LINE = 'humannewell is a new organization. This site is our open workbench.';

export const CONFIRM_SUBJECT = 'Confirm your spot at the well';

/** Escape a string for safe interpolation into HTML text and attribute values. */
export function escapeHtml(value: string): string {
	return value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&#39;');
}

function dotsRow(): string {
	const cells = COLORWAY_DOTS.map(
		(color) =>
			`<td bgcolor="${color}" style="background:${color};"><div style="width:14px;height:14px;border-radius:7px;background:${color};line-height:14px;">&nbsp;</div></td>`,
	).join('');
	return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>${cells}</tr></table>`;
}

export interface EmailShellOptions {
	/** Inner HTML for the paper body panel (paragraphs, CTA, notes). */
	bodyHtml: string;
}

/**
 * Shared email chrome: emerald ground header bar (icon + wordmark), bordered
 * paper body panel, footer with colorway dots + honest-status line.
 */
export function renderShell({ bodyHtml }: EmailShellOptions): string {
	const font = `font-family:${FONT_STACK};`;
	const url = escapeHtml('https://humannewell.org/icon-512.png');
	return [
		'<!DOCTYPE html>',
		'<html lang="en">',
		'<head>',
		'<meta charset="utf-8" />',
		'<meta name="viewport" content="width=device-width, initial-scale=1" />',
		'<meta name="color-scheme" content="light" />',
		'<title>humannewell</title>',
		'</head>',
		`<body style="margin:0;padding:0;background:${FIELD};" bgcolor="${FIELD}">`,
		`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${FIELD}" style="background:${FIELD};">`,
		'<tr><td align="center" style="padding:32px 12px;">',
		`<table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" style="width:560px;max-width:560px;">`,
		// Header: emerald ground bar with hosted heart-eye mark + wordmark.
		`<tr><td bgcolor="${GROUND}" style="background:${GROUND};border:3px solid ${GROUND};border-bottom:0;padding:24px 28px;">`,
		'<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>',
		`<td style="padding-right:14px;"><img src="${url}" width="64" height="64" alt="humannewell" style="display:block;width:64px;height:64px;border:0;border-radius:32px;" /></td>`,
		`<td style="${font}font-size:22px;font-weight:700;color:#FFFFFF;letter-spacing:1px;">humannewell</td>`,
		'</tr></table>',
		'</td></tr>',
		// Body: paper panel with the signature thick ground border.
		`<tr><td bgcolor="${PAPER}" style="background:${PAPER};border:3px solid ${GROUND};padding:32px 28px;${font}color:${GROUND};font-size:16px;line-height:1.6;">`,
		bodyHtml,
		'</td></tr>',
		// Footer: amber top rule, colorway dots, honest-status line.
		`<tr><td bgcolor="${FIELD}" style="background:${FIELD};border:3px solid ${GROUND};border-top:6px solid ${AMBER};padding:20px 28px;${font}color:${MUTED};font-size:13px;line-height:1.5;">`,
		`<div style="margin-bottom:12px;">${dotsRow()}</div>`,
		`<div style="margin-bottom:4px;">${escapeHtml(HONEST_STATUS_LINE)}</div>`,
		'<div><a href="https://humannewell.org" style="color:#14B87A;text-decoration:underline;">humannewell.org</a></div>',
		'</td></tr>',
		'</table>',
		'</td></tr>',
		'</table>',
		'</body>',
		'</html>',
	].join('');
}

/**
 * Render the double opt-in confirmation email.
 * Returns the HTML version plus a plain-text alternative carrying the raw URL.
 * `confirmUrl` is escaped for both the href attribute and visible text.
 */
export function renderConfirmEmail(confirmUrl: string): { html: string; text: string } {
	const safeUrl = escapeHtml(confirmUrl);
	const font = `font-family:${FONT_STACK};`;
	const bodyHtml = [
		'<p style="margin:0 0 16px;font-size:24px;font-weight:800;line-height:1.25;">One click and you\'re in the loop.</p>',
		'<p style="margin:0 0 24px;">We send occasional notes — real updates only, no drip campaigns.</p>',
		'<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>',
		`<td bgcolor="${EMERALD}" style="background:${EMERALD};border-radius:4px;" align="center">`,
		`<a href="${safeUrl}" style="display:inline-block;padding:14px 28px;${font}font-size:16px;font-weight:700;color:${GROUND};text-decoration:none;">Confirm — dig in &rarr;</a>`,
		'</td></tr></table>',
		`<p style="margin:20px 0 0;font-size:13px;color:${MUTED};">If the button doesn't work, paste this into your browser:<br /><a href="${safeUrl}" style="color:${MUTED};word-break:break-all;">${safeUrl}</a></p>`,
		'<p style="margin:16px 0 0;font-size:13px;color:#5B7A6E;">This link expires in 24 hours.</p>',
	].join('');

	const text = [
		'Confirm your spot at the well',
		'',
		"One click and you're in the loop. We send occasional notes — real updates only, no drip campaigns.",
		'',
		'Confirm here:',
		confirmUrl,
		'',
		'This link expires in 24 hours.',
		'',
		HONEST_STATUS_LINE,
	].join('\r\n');

	return { html: renderShell({ bodyHtml }), text };
}
