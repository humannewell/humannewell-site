/**
 * GET /badges/:slug.svg — centrally hosted registry badge.
 * The badge is an attestation made by this registry; it is generated live
 * from the seed and never shipped as a copyable asset. Unknown slugs get a
 * valid "not in registry" SVG, never a 404.
 */
import seed from '../../src/data/registry/seed.json';
import { registrySchema, type RegistryEntry } from '../../src/data/registry/schema';

interface BadgeState {
	message: string;
	color: string;
}

function badgeFor(slug: string): BadgeState {
	const parsed = registrySchema.safeParse(seed);
	if (parsed.success) {
		const entry = parsed.data.find((e: RegistryEntry) => e.slug === slug);
		if (entry) {
			return entry.verified_badge
				? { message: 'verified', color: '#1d5c14' }
				: { message: 'not verified', color: '#57544a' };
		}
	}
	return { message: 'not in registry', color: '#8a8a8a' };
}

function svg(label: string, message: string, color: string): string {
	// Widths approximate at 11px Verdana; generous padding keeps text unclipped.
	const labelW = Math.round(label.length * 6.6) + 20;
	const msgW = Math.round(message.length * 6.6) + 20;
	const width = labelW + msgW;
	const esc = (s: string) =>
		s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="20" role="img" aria-label="${esc(label)}: ${esc(message)}">
<title>${esc(label)}: ${esc(message)}</title>
<linearGradient id="s" x2="0" y2="100%">
<stop offset="0" stop-color="#bbb" stop-opacity=".1"/><stop offset="1" stop-opacity=".1"/>
</linearGradient>
<clipPath id="r"><rect width="${width}" height="20" rx="3" fill="#fff"/></clipPath>
<g clip-path="url(#r)">
<rect width="${labelW}" height="20" fill="#555"/>
<rect x="${labelW}" width="${msgW}" height="20" fill="${color}"/>
<rect width="${width}" height="20" fill="url(#s)"/>
</g>
<g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11">
<text x="${labelW / 2}" y="14" fill="#010101" fill-opacity=".3">${esc(label)}</text>
<text x="${labelW / 2}" y="13">${esc(label)}</text>
<text x="${labelW + msgW / 2}" y="14" fill="#010101" fill-opacity=".3">${esc(message)}</text>
<text x="${labelW + msgW / 2}" y="13">${esc(message)}</text>
</g>
</svg>`;
}

export const onRequestGet: PagesFunction<{ slug: string | string[] }> = ({ params }) => {
	const raw = params.slug;
	const slug = Array.isArray(raw) ? raw[0] : raw;
	const { message, color } = badgeFor(slug);
	return new Response(svg('human-tech', message, color), {
		headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'max-age=300' },
	});
};
