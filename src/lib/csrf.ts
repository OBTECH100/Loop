import { ApiError } from "@/lib/errors";

const hostOf = (url: string | undefined) => {
  try {
    return url ? new URL(url).host : null;
  } catch {
    return null;
  }
};

/**
 * Cross-site request protection for every state-changing API call (POST, PUT, PATCH, DELETE).
 *
 * A browser always tells us where a request came from (the Origin header). If a page on ANOTHER website tries to make your
 * browser submit something to LOOP while you are signed in, the origin will not be ours and the request is refused. Session
 * cookies are also SameSite=Lax, so this is a second, independent layer.
 *
 * Requests with no Origin at all (curl, server-to-server, tests) are not browsers acting on a signed-in person's behalf, so
 * they are allowed; if the browser sent a Fetch-Metadata header instead, it must say same-origin.
 */
export function assertSameOrigin(req: Request): void {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return;

  const blocked = () => new ApiError(403, "CROSS_SITE", "This request was blocked because it did not come from this site.");
  const origin = req.headers.get("origin");
  if (origin) {
    const originHost = hostOf(origin); // "null" and junk origins are not a host: refused
    const ours = new Set(
      [req.headers.get("x-forwarded-host"), req.headers.get("host"), hostOf(req.url), hostOf(process.env.AUTH_URL ?? process.env.NEXTAUTH_URL)].filter(Boolean),
    );
    if (!originHost || !ours.has(originHost)) throw blocked();
    return;
  }
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") throw blocked();
}
