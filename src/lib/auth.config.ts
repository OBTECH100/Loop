import type { NextAuthConfig } from "next-auth";

<<<<<<< HEAD
/**
 * Auth.js configuration (sessions, pages, token callbacks). The middleware does NOT use Auth.js: see session-token.ts.
=======
const PROTECTED_PREFIXES = ["/dashboard", "/inbox", "/settings", "/analytics", "/themes", "/ask-loop", "/reports", "/notifications", "/sources", "/admin"];

/**
 * Edge-safe config (no Prisma / bcrypt) shared with middleware.
 * Middleware only improves UX by redirecting signed-out visitors; real enforcement is in `withAuth` and page guards.
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
 */
export const authConfig = {
  pages: { signIn: "/login" },
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 7 },
  providers: [],
  callbacks: {
<<<<<<< HEAD
=======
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
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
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
