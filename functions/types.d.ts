/**
 * Ambient module declaration for `cloudflare:sockets`.
 *
 * The default @cloudflare/workers-types entrypoint does not export module
 * declarations for the `cloudflare:*` builtin modules (only the experimental
 * entrypoint does), so tsc -p functions/tsconfig.json can't resolve the
 * dynamic import in _lib/smtp.ts without this. Keep the surface minimal and
 * structurally compatible with the real runtime API.
 */
declare module 'cloudflare:sockets' {
	interface Socket {
		readable: ReadableStream<Uint8Array>;
		writable: WritableStream<Uint8Array>;
		startTls(options?: { expectedServerHostname?: string }): Socket;
		close(): void;
	}
	export function connect(
		address: { hostname: string; port: number },
		options?: { allowHalfOpen?: boolean; secureTransport?: 'off' | 'on' | 'starttls' },
	): Socket;
}
