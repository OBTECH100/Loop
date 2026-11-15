import { getToken } from "next-auth/jwt";

const quiet = { error() {}, warn() {}, debug() {} };

/**
 * READ-ONLY session lookup: decodes and verifies the session cookie and NEVER issues a Set-Cookie.
 *
 * Why this exists: Auth.js's own `auth()` / middleware wrapper re-issues ("rolls") the session cookie on every request
 * it sees. A background request (Next.js link prefetch, an in-flight fetch) that is answered after the sign-out
 * response would therefore put the session cookie straight back, so logout silently did not stick. Found in a
 * real-browser test. Only the Auth.js sign-in / sign-out handlers may set the cookie; everything else reads it here.
 *
 * `secure` mirrors Auth.js: on HTTPS only the `__Secure-` cookie name is accepted, on HTTP only the plain name, so a
 * cookie planted from a sibling subdomain or insecure origin cannot stand in for a real session.
 */
export async function readSessionUserId(req: { headers: Headers | Record<string, string> }, secure: boolean): Promise<string | null> {
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  if (!secret) return null;
  try {
    const token = await getToken({ req, secret, secureCookie: secure, logger: quiet as unknown as Console });
    return typeof token?.userId === "string" ? token.userId : null;
  } catch {
    return null;
  }
}

/** True when the request arrived over HTTPS (directly or through a proxy such as Vercel's edge). */
export const isSecureRequest = (forwardedProto: string | null, protocol: string) =>
  (forwardedProto ?? protocol.replace(":", "")) === "https";
