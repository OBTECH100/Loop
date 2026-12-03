import type { NextAuthConfig } from "next-auth";

const PROTECTED_PREFIXES = ["/dashboard", "/inbox", "/settings", "/analytics", "/themes", "/ask-loop", "/reports", "/notifications", "/sources", "/admin"];

/**
 * Edge-safe config (no Prisma / bcrypt) shared with middleware.
 * Middleware only improves UX by redirecting signed-out visitors; real enforcement is in `withAuth` and page guards.
 */
export const authConfig = {
  pages: { signIn: "/login" },
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 7 },
  providers: [],
  callbacks: {
    authorized({ auth, request }) {
      const { pathname } = request.nextUrl;
      const signedIn = !!auth?.user;
      if (PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return signedIn;
      // /login and /register are deliberately NOT redirected here. The cookie only proves a session
      // exists, not that the user still does (a reseeded database or a removed member leaves a stale
      // cookie), and redirecting from here as well as from the pages created an endless loop.
      // The pages themselves check the database and send valid sessions to the dashboard.
      return true;
    },
    jwt({ token, user }) {
      if (user?.id) token.userId = user.id;
      return token;
    },
    session({ session, token }) {
      if (token.userId && session.user) session.user.id = token.userId as string;
      session.authAt = typeof token.authAt === "number" ? token.authAt : 0;
      return session;
    },
  },
} satisfies NextAuthConfig;
