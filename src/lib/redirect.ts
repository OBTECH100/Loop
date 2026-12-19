const AUTH_ROUTES = ["/login", "/register", "/forgot-password", "/api"];

/**
 * Turns a `callbackUrl` into a path that is safe to send the browser to after sign-in.
 * Only same-site paths are accepted, so a crafted link can never bounce someone to another website
 * (open-redirect). Anything else falls back to the dashboard.
 *
 * Auth.js writes `callbackUrl` as an absolute URL, so `host` (e.g. `window.location.host`) is used to
 * confirm an absolute URL is ours before keeping only its path and query.
 */
export function safeRedirectPath(raw: unknown, host?: string, fallback = "/dashboard"): string {
  if (typeof raw !== "string") return fallback;
  let path = raw.trim();
  if (!path) return fallback;

  if (/^https?:\/\//i.test(path)) {
    try {
      const url = new URL(path);
      if (!host || url.host !== host) return fallback;
      path = url.pathname + url.search;
    } catch {
      return fallback;
    }
  }

  // eslint-disable-next-line no-control-regex
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\") || /[\u0000-\u001f]/.test(path)) return fallback;
  if (AUTH_ROUTES.some((r) => path === r || path.startsWith(`${r}/`) || path.startsWith(`${r}?`))) return fallback;
  return path;
}
