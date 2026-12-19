<<<<<<< HEAD
import { headers } from "next/headers";
import NextAuth, { CredentialsSignin } from "next-auth";
=======
import NextAuth, { CredentialsSignin, type Profile } from "next-auth";
import type { JWT } from "next-auth/jwt";
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import bcrypt from "bcryptjs";
import { authConfig } from "@/lib/auth.config";
import { loginSchema } from "@/lib/validations/auth";
import { prisma } from "@/lib/prisma";
<<<<<<< HEAD
import { clear, clientIp, hit, peek, type Rule } from "@/lib/rate-limit";
import { LOGIN_EMAIL, LOGIN_EMAIL_IP, LOGIN_IP } from "@/lib/rate-limit-rules";
import { isSecureRequest, readSessionUserId } from "@/lib/session-token";
=======
import { clear, clientIp, hit, isBlocked, loginRules } from "@/lib/rate-limit";
import { costsMoreThanNeeded, hashPassword } from "@/lib/password-hash";
import { googleEnabled } from "@/lib/google-config";
import { z } from "zod";
import { verificationRequired } from "@/lib/verification-config";
import { CodeError, verifyEmailCode } from "@/services/email-verification.service";
import { isUsableGoogleProfile, resolveGoogleUser } from "@/services/oauth.service";
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd

// Compared against when the email is unknown, so response time does not reveal which emails exist.
const DUMMY_HASH = "$2b$12$Gd6ZrwYU8gYqy3IU.ELv.u9gZ/86GJ6ZUMfw/D.Ku0NdegrQ/g6x6";

<<<<<<< HEAD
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
=======
/** Thrown when sign-in is paused for too many wrong guesses. The browser gets `code: "rate_limited"` and shows a clear message. */
class RateLimitedSignin extends CredentialsSignin {
  code = "rate_limited";
}

/** Correct password, but the email has not been confirmed yet. The form offers to resend the link. */
class EmailNotVerifiedSignin extends CredentialsSignin {
  code = "email_not_verified";
}

/** The 6-digit confirmation code was refused. `code` tells the verification screen which message to show. */
class InvalidCodeSignin extends CredentialsSignin {
  code = "invalid_code";
}
class CodeExpiredSignin extends CredentialsSignin {
  code = "code_expired";
}
class TooManyCodeAttemptsSignin extends CredentialsSignin {
  code = "too_many_attempts";
}

const codeLoginSchema = z.object({ email: z.string().trim().toLowerCase().email().max(254), code: z.string().regex(/^\d{6}$/) });

/**
 * Puts OUR user id in the session token. Without a database adapter, `user.id` after a Google sign-in is Google's own id,
 * so the Google branch swaps it for ours (creating the user and workspace on first sign-in).
 */
export async function jwtCallback({
  token,
  user,
  account,
  profile,
}: {
  token: JWT;
  user?: { id?: string } | null;
  account?: { provider?: string } | null;
  profile?: Profile;
}): Promise<JWT> {
  // `user` / `account` only exist at the moment of signing in. Stamp that moment: unlike the token's own `iat`, it is NOT
  // refreshed as the session rolls forward, so "signed in before the password changed" can be told apart later.
  if (user || account) token.authAt = Math.floor(Date.now() / 1000);
  if (account?.provider === "google") {
    if (!profile || !isUsableGoogleProfile(profile)) throw new Error("Google profile has no verified email.");
    token.userId = (await resolveGoogleUser(profile)).id;
    return token;
  }
  if (user?.id) token.userId = user.id;
  return token;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw, request) {
        const parsed = loginSchema.safeParse(raw);
<<<<<<< HEAD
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
=======
        const typed = (raw as { email?: unknown } | undefined)?.email;
        const email = parsed.success ? parsed.data.email : typeof typed === "string" ? typed.trim().toLowerCase().slice(0, 254) : "";
        const rules = loginRules(email || "-", clientIp(request?.headers ?? new Headers()));

        // Paused? Say so BEFORE touching the password, so a locked-out guesser learns nothing from the answer.
        for (const rule of rules) if ((await isBlocked(rule)).blocked) throw new RateLimitedSignin();

        const user = parsed.success ? await prisma.user.findUnique({ where: { email: parsed.data.email } }) : null;
        const valid = parsed.success ? await bcrypt.compare(parsed.data.password, user?.passwordHash ?? DUMMY_HASH) : false;
        if (!user || !valid) {
          for (const rule of rules) await hit(rule); // only failures count
          return null;
        }
        await clear(rules[0]!); // a correct password wipes this person's failure count on this device
        // An account made at a higher cost than this machine uses (older sign-up) is re-hashed once, so every later sign-in is quicker.
        if (parsed.success && costsMoreThanNeeded(user.passwordHash)) {
          await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(parsed.data.password) } });
        }
        // Checked only AFTER the password is right, so this answer never reveals anything to someone guessing.
        if (verificationRequired() && !user.emailVerifiedAt) throw new EmailNotVerifiedSignin();
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
        return { id: user.id, name: user.name, email: user.email };
      },
    }),
    // Sign-up confirmation: the code emailed to the new person proves they own the address, which confirms the account and
    // signs them in, so the flow ends on the dashboard without asking for the password a second time.
    Credentials({
      id: "email-code",
      name: "Email code",
      credentials: { email: {}, code: {} },
      async authorize(raw, request) {
        const parsed = codeLoginSchema.safeParse(raw);
        if (!parsed.success) throw new InvalidCodeSignin();
        const { email, code } = parsed.data;
        const ip = clientIp(request?.headers ?? new Headers());
        // Every attempt counts, right or wrong: 15 per device per 15 minutes, 15 per address per hour.
        for (const rule of [
          { scope: "code:ip", id: ip, limit: 15, windowSec: 15 * 60 },
          { scope: "code:email", id: email, limit: 15, windowSec: 60 * 60 },
        ]) {
          if (!(await hit(rule)).allowed) throw new RateLimitedSignin();
        }
        try {
          return await verifyEmailCode(email, code);
        } catch (err) {
          if (err instanceof CodeError) throw err.kind === "expired" ? new CodeExpiredSignin() : err.kind === "too_many" ? new TooManyCodeAttemptsSignin() : new InvalidCodeSignin();
          throw err;
        }
      },
    }),
    ...(googleEnabled() ? [Google] : []),
  ],
  callbacks: {
    ...authConfig.callbacks,
    // Refuse Google accounts whose email Google has not verified (the user lands on /login?error=AccessDenied).
    signIn({ account, profile }) {
      if (account?.provider !== "google") return true;
      return !!profile && isUsableGoogleProfile(profile);
    },
    jwt: jwtCallback,
  },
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
