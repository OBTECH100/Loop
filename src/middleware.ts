import { NextResponse, type NextRequest } from "next/server";
import { isProtectedPath } from "@/lib/routes";
import { isSecureRequest, readSessionUserId } from "@/lib/session-token";

/**
 * Redirects only (a UX convenience; real enforcement is in `withAuth` and the page guards). It reads the session
 * without ever setting a cookie, so a prefetch or any other request can never resurrect a signed-out session.
 */
export default async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const secure = isSecureRequest(req.headers.get("x-forwarded-proto"), req.nextUrl.protocol);
  const signedIn = (await readSessionUserId(req, secure)) !== null;

  if (isProtectedPath(pathname) && !signedIn) return NextResponse.redirect(new URL("/login", req.nextUrl));
  if (signedIn && (pathname === "/login" || pathname === "/register")) return NextResponse.redirect(new URL("/dashboard", req.nextUrl));
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|icon.svg|.*\\.(?:svg|png|jpg|jpeg|ico|webp)$).*)"],
};
