/**
 * Minimal SMTP client for Cloudflare Workers over the raw TCP socket API
 * (`cloudflare:sockets`). CF Workers can't run nodemailer, so this speaks the
 * protocol directly: port 587 submission with STARTTLS — the Workers model is
 * a plaintext `connect()` that upgrades in place via `startTls()`, which is
 * exactly how 587 works.
 *
 * Flow: read 220 greeting → EHLO → STARTTLS (220, RFC 3207) → startTls() → EHLO →
 * AUTH PLAIN (base64 \0user\0pass) → MAIL FROM → RCPT TO → DATA (354) →
 * payload (CRLF, dot-stuffed, terminated \r\n.\r\n) → 250 → QUIT.
 *
 * Structured as a small state machine over readLine()/writeLine() so tests can
 * inject a thin fake socket via `deps.connect` (and so vitest/node never
 * touches the `cloudflare:sockets` dynamic import).
 */

export interface SmtpOptions {
	host: string;
	port: number;
	user: string;
	pass: string;
	from: string;
	to: string;
	subject: string;
	html: string;
	text: string;
}

export interface SmtpSocket {
	readable: ReadableStream<Uint8Array>;
	writable: WritableStream<Uint8Array>;
	startTls(options?: { expectedServerHostname?: string }): SmtpSocket | Promise<SmtpSocket>;
	close(): void;
}

export type SmtpConnect = (
	address: { hostname: string; port: number },
	options?: { secureTransport?: 'off' | 'on' | 'starttls'; allowHalfOpen?: boolean },
) => Promise<SmtpSocket>;

export interface SmtpDeps {
	connect?: SmtpConnect;
}

interface Transport {
	readLine(): Promise<string>;
	write(text: string): Promise<void>;
	startTls(): Promise<Transport>;
	close(): Promise<void>;
}

function makeTransport(socket: SmtpSocket): Transport {
	const reader = socket.readable.getReader();
	const writer = socket.writable.getWriter();
	const decoder = new TextDecoder();
	const encoder = new TextEncoder();
	let buf = '';

	async function readLine(): Promise<string> {
		for (;;) {
			const idx = buf.indexOf('\r\n');
			if (idx !== -1) {
				const line = buf.slice(0, idx);
				buf = buf.slice(idx + 2);
				return line;
			}
			const { done, value } = await reader.read();
			if (done) throw new Error(`SMTP connection closed unexpectedly (buffered: ${JSON.stringify(buf)})`);
			buf += decoder.decode(value, { stream: true });
		}
	}

	return {
		readLine,
		async write(text: string) {
			await writer.write(encoder.encode(text));
		},
		async startTls() {
			// Locks must be released before the runtime swaps the streams.
			writer.releaseLock();
			reader.releaseLock();
			buf = '';
			return makeTransport(await socket.startTls());
		},
		async close() {
			writer.releaseLock();
			socket.close();
		},
	};
}

interface SmtpResponse {
	code: number;
	text: string;
}

/** Read one reply, following 250-CONT multi-line responses until the final line. */
async function readResponse(io: Transport): Promise<SmtpResponse> {
	const lines: string[] = [];
	for (;;) {
		const line = await io.readLine();
		lines.push(line);
		if (line.length >= 4 && line[3] === '-') continue;
		const code = Number(line.slice(0, 3));
		if (!Number.isInteger(code) || code < 100 || code > 599) {
			throw new Error(`SMTP malformed response: ${line}`);
		}
		return { code, text: lines.join('\r\n') };
	}
}

async function expectCode(io: Transport, expected: number, step: string): Promise<SmtpResponse> {
	const res = await readResponse(io);
	if (res.code !== expected) {
		throw new Error(`SMTP ${step} failed (expected ${expected}, got ${res.code}): ${res.text}`);
	}
	return res;
}

/** Prefix every line starting with "." with an extra dot (RFC 5321 4.5.2). */
export function dotStuff(payload: string): string {
	return payload
		.split('\r\n')
		.map((line) => (line.startsWith('.') ? `.${line}` : line))
		.join('\r\n');
}

function utf8ToBase64(str: string): string {
	const bytes = new TextEncoder().encode(str);
	let bin = '';
	const chunkSize = 0x8000;
	for (let i = 0; i < bytes.length; i += chunkSize) {
		bin += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
	}
	return btoa(bin);
}

function wrap76(base64: string): string {
	return (base64.match(/.{1,76}/g) ?? []).join('\r\n');
}

function buildMessage(opts: SmtpOptions): string {
	const boundary = `hn-${crypto.randomUUID()}`;
	const part = (contentType: string, body: string) =>
		[
			`--${boundary}`,
			`Content-Type: ${contentType}; charset=utf-8`,
			'Content-Transfer-Encoding: base64',
			'',
			wrap76(utf8ToBase64(body)),
			'',
		].join('\r\n');

	return [
		`From: ${opts.from}`,
		`To: ${opts.to}`,
		`Subject: ${opts.subject}`,
		`Date: ${new Date().toUTCString()}`,
		'MIME-Version: 1.0',
		`Content-Type: multipart/alternative; boundary="${boundary}"`,
		'',
		part('text/plain', opts.text),
		part('text/html', opts.html),
		`--${boundary}--`,
	].join('\r\n');
}

export async function sendViaSmtp(opts: SmtpOptions, deps: SmtpDeps = {}): Promise<void> {
	const connect = deps.connect ?? (await import('cloudflare:sockets')).connect as unknown as SmtpConnect;
	// secureTransport lives in the runtime's SECOND (options) argument; the
	// shipped workers-types 1-arg shape is outdated vs the real API
	let io = makeTransport(await connect(
		{ hostname: opts.host, port: opts.port },
		{ secureTransport: 'starttls' },
	));

	await expectCode(io, 220, 'greeting');

	await io.write('EHLO humannewell.org\r\n');
	await expectCode(io, 250, 'EHLO');

	await io.write('STARTTLS\r\n');
	// RFC 3207: the server replies 220 ("Ready to start TLS"), not 250
	await expectCode(io, 220, 'STARTTLS');
	io = await io.startTls();

	await io.write('EHLO humannewell.org\r\n');
	await expectCode(io, 250, 'EHLO (TLS)');

	const creds = btoa(`\0${opts.user}\0${opts.pass}`);
	await io.write(`AUTH PLAIN ${creds}\r\n`);
	await expectCode(io, 235, 'AUTH');

	await io.write(`MAIL FROM:<${opts.from}>\r\n`);
	await expectCode(io, 250, 'MAIL FROM');

	await io.write(`RCPT TO:<${opts.to}>\r\n`);
	await expectCode(io, 250, 'RCPT TO');

	await io.write('DATA\r\n');
	await expectCode(io, 354, 'DATA');

	await io.write(`${dotStuff(buildMessage(opts))}\r\n.\r\n`);
	await expectCode(io, 250, 'message delivery');

	await io.write('QUIT\r\n');
	try {
		await expectCode(io, 221, 'QUIT');
	} catch {
		// Some servers close immediately after accepting DATA — not an error.
	}
	await io.close();
}
