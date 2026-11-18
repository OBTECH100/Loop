import { headers } from "next/headers";
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { authConfig } from "@/lib/auth.config";
import { loginSchema } from "@/lib/validations/auth";
import { prisma } from "@/lib/prisma";
import { clear, clientIp, hit, peek, type Rule } from "@/lib/rate-limit";
import { LOGIN_EMAIL, LOGIN_EMAIL_IP, LOGIN_IP } from "@/lib/rate-limit-rules";
import { isSecureRequest, readSessionUserId } from "@/lib/session-token";

// Compared against when the email is unknown, so response time does not reveal which emails exist.
const DUMMY_HASH = "$2b$12$Gd6ZrwYU8gYqy3IU.ELv.u9gZ/86GJ6ZUMfw/D.Ku0NdegrQ/g6x6";

/** Surfaced to the login form as `code: "rate_limited"` so it can say "too many attempts" instead of "wrong password". */
class RateLimited extends CredentialsSignin {
  code = "rate_limited";
}

const loginSubjects = (email: string, ip: string): [Rule, string][] => [
  [LOGIN_EMAIL_IP, `${email}|${ip}`],
  [LOGIN_IP, ip],
  [LOGIN_EMAIL, email],
];

export const { handlers } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw, request) {
        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;
        const { email, password } = parsed.data;
        const subjects = loginSubjects(email, clientIp(request.headers));

        // Once a limit is reached, refuse BEFORE the (deliberately slow) password check. The answer is the same whether or
        // not the account exists, and blocked attempts are not counted, so they do not extend the lockout.
        const states = await Promise.all(subjects.map(([rule, subject]) => peek(rule, subject)));
        if (states.some((s) => s.blocked)) throw new RateLimited();

        const user = await prisma.user.findUnique({ where: { email } });
        const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
        if (!user || !valid) {
          await Promise.all(subjects.map(([rule, subject]) => hit(rule, subject))); // only FAILURES are counted
          return null;
        }
        await clear(LOGIN_EMAIL_IP, subjects[0][1]); // a successful sign-in forgets earlier typos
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
