/**
 * Is LOOP running on the developer's own computer?
 *  - `npm run dev`: yes.
 *  - `npm run fast` / `npm start` with AUTH_URL pointing at localhost: yes. That is production MODE (fast, no compiling) on
 *    your own machine, so it should still behave like local development: show the verification code on screen when no email
 *    server exists, and so on.
 *  - Anything on Vercel, or with a real public AUTH_URL: no.
 * Tests (NODE_ENV "test") are not "local" unless a test says so.
 */
export function isLocalRun(): boolean {
  if (process.env.NODE_ENV === "development") return true;
  if (process.env.VERCEL) return false;
  const url = process.env.AUTH_URL ?? process.env.NEXTAUTH_URL ?? "";
  return process.env.NODE_ENV === "production" && /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i.test(url);
}
