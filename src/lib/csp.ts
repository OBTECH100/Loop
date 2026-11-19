/**
 * Content-Security-Policy with a per-request nonce (edge-safe: no Node APIs).
 *
 * Scripts run only if they carry this request's nonce (or were loaded by such a script: 'strict-dynamic'), so an
 * injected <script> or inline handler is blocked even if an XSS bug slips through. Styles still allow 'unsafe-inline'
 * because React and Recharts set inline style attributes; that is a much smaller risk than inline scripts.
 * In development React needs eval and a websocket for hot reload, so those are added only there.
 */
export function buildCsp(nonce: string, dev = false): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${dev ? " ws: wss:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

/** A fresh, unguessable value per request. */
export function newNonce(): string {
  return btoa(crypto.randomUUID());
}
