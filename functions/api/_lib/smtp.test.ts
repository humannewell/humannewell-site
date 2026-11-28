import { describe, expect, it } from 'vitest';
import { dotStuff, sendViaSmtp, type SmtpConnect, type SmtpOptions, type SmtpSocket } from './smtp';

/**
 * Scripted fake socket: each queued string is delivered as one chunk on the
 * readable side; everything written to the writable side is captured. The
 * remaining script carries over into the STARTTLS upgrade socket, so a single
 * script drives the whole conversation. highWaterMark 0 keeps pulls strictly
 * on-demand — otherwise the stream eagerly refills and a chunk gets stranded
 * in the abandoned pre-TLS stream across the STARTTLS handover.
 */
function fakeConnect(script: string[]) {
	const queue = [...script]; // tests share the module-level arrays — never mutate them
	const sentChunks: Uint8Array[] = [];
	const encoder = new TextEncoder();

	function makeSocket(): SmtpSocket {
		return {
			readable: new ReadableStream<Uint8Array>(
				{
					pull(controller) {
						const next = queue.shift();
						if (next === undefined) controller.close();
						else controller.enqueue(encoder.encode(next));
					},
				},
				{ highWaterMark: 0 },
			),
			writable: new WritableStream<Uint8Array>({
				write(chunk) {
					sentChunks.push(chunk);
				},
			}),
			startTls() {
				return makeSocket();
			},
			close() {},
		};
	}

	const connect: SmtpConnect = async () => makeSocket();
	return { connect, sentText: () => sentChunks.map((c) => new TextDecoder().decode(c)).join('') };
}

const OPTS: SmtpOptions = {
	host: 'mail.jordannewell.com',
	port: 587,
	user: 'well@humannewell.org',
	pass: 'sekret',
	from: 'well@humannewell.org',
	to: 'sub@example.com',
	subject: 'Confirm your spot at the well',
	html: '<p>Confirm now</p>',
	text: 'Confirm now',
};

const HAPPY_SCRIPT = [
	'220 mail.jordannewell.com ESMTP ready\r\n',
	'250-mail.jordannewell.com\r\n250-STARTTLS\r\n250 AUTH PLAIN\r\n',
	'220 2.0.0 Ready to start TLS\r\n', // STARTTLS (RFC 3207: 220, not 250)
	'250-mail.jordannewell.com\r\n250 AUTH PLAIN\r\n',
	'235 2.0.0 accepted\r\n',
	'250 2.1.0 OK\r\n',
	'250 2.1.5 OK\r\n',
	'354 go ahead\r\n',
	'250 2.0.0 queued\r\n',
	'221 2.0.0 bye\r\n',
];

describe('sendViaSmtp', () => {
	it('speaks the full 587 STARTTLS conversation on the happy path', async () => {
		const fake = fakeConnect(HAPPY_SCRIPT);
		await sendViaSmtp(OPTS, { connect: fake.connect });

		const out = fake.sentText();
		const lines = out.split('\r\n');

		// Command sequence, in order.
		expect(out).toContain('EHLO humannewell.org');
		expect(out).toContain('STARTTLS');
		expect(out).toContain(`AUTH PLAIN ${btoa('\0well@humannewell.org\0sekret')}`);
		expect(out).toContain('MAIL FROM:<well@humannewell.org>');
		expect(out).toContain('RCPT TO:<sub@example.com>');
		expect(out).toContain('DATA');
		expect(out).toContain('QUIT');

		// Envelope commands appear before DATA.
		expect(lines.indexOf('STARTTLS')).toBeLessThan(lines.indexOf('DATA'));
		expect(lines.indexOf('AUTH PLAIN ' + btoa('\0well@humannewell.org\0sekret'))).toBeLessThan(lines.indexOf('DATA'));

		// MIME payload: multipart/alternative with both parts, boundary framed.
		expect(out).toContain('Content-Type: multipart/alternative; boundary="');
		expect(out).toContain('Content-Type: text/plain; charset=utf-8');
		expect(out).toContain('Content-Type: text/html; charset=utf-8');
		expect(out).toContain('Subject: Confirm your spot at the well');
		expect(out).toContain('\r\n.\r\n'); // terminating dot after the payload
	});

	it('escapes leading-dot content and base64-encodes it out of the DATA stream', async () => {
		const fake = fakeConnect(HAPPY_SCRIPT);
		await sendViaSmtp({ ...OPTS, text: '.Leading dot line\r\nplain line' }, { connect: fake.connect });
		const out = fake.sentText();
		expect(dotStuff('.Leading dot line')).toBe('..Leading dot line');
		// Parts are base64 (wrapped at 76 chars), so no content line can start
		// with "." — the only lone-dot line in DATA is the terminator itself.
		expect(out).not.toContain('\r\n.\r\n.\r\n');
		expect(out).toContain('\r\n.\r\n');
	});

	it('throws with the server line when RCPT is rejected', async () => {
		const fake = fakeConnect([
			'220 ready\r\n',
			'250-helo\r\n250 AUTH PLAIN\r\n',
			'220 ok\r\n', // STARTTLS (RFC 3207: 220)
			'250-helo\r\n250 AUTH PLAIN\r\n',
			'235 ok\r\n',
			'250 ok\r\n',
			'550 5.1.1 no such user here\r\n',
		]);
		await expect(sendViaSmtp(OPTS, { connect: fake.connect })).rejects.toThrow(
			/SMTP RCPT TO failed \(expected 250, got 550\): 550 5\.1\.1 no such user here/,
		);
	});

	it('throws when the greeting is not 220', async () => {
		const fake = fakeConnect(['554 go away\r\n']);
		await expect(sendViaSmtp(OPTS, { connect: fake.connect })).rejects.toThrow(/SMTP greeting failed.*554/);
	});

	it('parses multi-line EHLO responses that arrive as one chunk', async () => {
		const fake = fakeConnect(['220 ready\r\n250-a\r\n250-b\r\n250 AUTH\r\n', ...HAPPY_SCRIPT.slice(2)]);
		await expect(sendViaSmtp(OPTS, { connect: fake.connect })).resolves.toBeUndefined();
	});
});

describe('dotStuff', () => {
	it('escapes only leading dots and preserves CRLF structure', () => {
		expect(dotStuff('a\r\n.b\r\n..c\r\nd')).toBe('a\r\n..b\r\n...c\r\nd');
		expect(dotStuff('no dots')).toBe('no dots');
	});
});
