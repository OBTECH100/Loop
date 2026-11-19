import { NextResponse, type NextRequest } from "next/server";
import { buildCsp, newNonce } from "@/lib/csp";
import { isProtectedPath } from "@/lib/routes";
import { isSecureRequest, readSessionUserId } from "@/lib/session-token";

/**
 * Redirects, plus the Content-Security-Policy (a UX convenience; real enforcement is in `withAuth` and the page guards). It reads the session
 * without ever setting a cookie, so a prefetch or any other request can never resurrect a signed-out session.
 */
export default async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const secure = isSecureRequest(req.headers.get("x-forwarded-proto"), req.nextUrl.protocol);
  const signedIn = (await readSessionUserId(req, secure)) !== null;

  if (isProtectedPath(pathname) && !signedIn) return NextResponse.redirect(new URL("/login", req.nextUrl));
  if (signedIn && (pathname === "/login" || pathname === "/register")) return NextResponse.redirect(new URL("/dashboard", req.nextUrl));

  // A new nonce per request. Next.js reads it from the REQUEST headers and stamps it on its own inline scripts.
  const nonce = newNonce();
  const csp = buildCsp(nonce, process.env.NODE_ENV !== "production");
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("content-security-policy", csp);
  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set("content-security-policy", csp);
  return res;
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|icon.svg|.*\\.(?:svg|png|jpg|jpeg|ico|webp)$).*)"],
};
