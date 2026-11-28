/**
 * Note on `cloudflare:sockets`:
 * The shipped @cloudflare/workers-types entrypoint declares the module with a
 * narrower `connect()` address type than the real runtime accepts (it omits
 * `secureTransport`, which IS supported and REQUIRED for startTls() on port
 * 587 STARTTLS flows). The call site in _lib/smtp.ts casts the address object
 * to the real runtime shape instead of re-declaring the module here, because
 * duplicate `declare module` blocks merge overloads and defeat the widening.
 */
