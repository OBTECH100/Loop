import { headers } from "next/headers";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { authConfig } from "@/lib/auth.config";
import { loginSchema } from "@/lib/validations/auth";
import { prisma } from "@/lib/prisma";
import { isSecureRequest, readSessionUserId } from "@/lib/session-token";

// Compared against when the email is unknown, so response time does not reveal which emails exist.
const DUMMY_HASH = "$2b$12$Gd6ZrwYU8gYqy3IU.ELv.u9gZ/86GJ6ZUMfw/D.Ku0NdegrQ/g6x6";

export const { handlers } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw) {
        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;
        const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
        const valid = await bcrypt.compare(parsed.data.password, user?.passwordHash ?? DUMMY_HASH);
        if (!user || !valid) return null;
        return { id: user.id, name: user.name, email: user.email };
      },
    }),
  ],
});

/**
 * Who is signed in, for server code (API routes, pages). Read-only: it never sets a cookie, unlike Auth.js's `auth()`,
 * which re-issues the session cookie and could undo a sign-out that is still in flight. See session-token.ts.
 */
export async function getSessionUserId(): Promise<string | null> {
  const h = headers();
  return readSessionUserId(
    { headers: new Headers({ cookie: h.get("cookie") ?? "" }) },
    isSecureRequest(h.get("x-forwarded-proto"), "http:"),
  );
}
