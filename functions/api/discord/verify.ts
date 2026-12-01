/**
 * Discord Interactions Ed25519 verification.
 * Spec: X-Signature-Ed25519 (hex) over (X-Signature-Timestamp + rawBody),
 * checked against the app's public verify key. Zero-dep WebCrypto — the
 * Workers runtime supports Ed25519 natively.
 */

function hexToBytes(hex: string): Uint8Array | null {
	if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length % 2 !== 0) return null;
	const out = new Uint8Array(hex.length / 2);
	for (let i = 0; i < out.length; i++) {
		out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
	}
	return out;
}

export async function verifyInteraction(
	request: Request,
	rawBody: string,
	publicKeyHex: string | undefined,
): Promise<boolean> {
	const sigHex = request.headers.get('X-Signature-Ed25519');
	const ts = request.headers.get('X-Signature-Timestamp');
	if (!sigHex || !ts || !publicKeyHex) return false;

	const sig = hexToBytes(sigHex);
	const keyBytes = hexToBytes(publicKeyHex);
	if (!sig || sig.length !== 64 || !keyBytes || keyBytes.length !== 32) return false;

	const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'Ed25519' }, false, [
		'verify',
	]);
	return crypto.subtle.verify({ name: 'Ed25519' }, key, sig, new TextEncoder().encode(ts + rawBody));
}
