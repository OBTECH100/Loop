import NextAuth, { CredentialsSignin, type Profile } from "next-auth";
import type { JWT } from "next-auth/jwt";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import bcrypt from "bcryptjs";
import { authConfig } from "@/lib/auth.config";
import { loginSchema } from "@/lib/validations/auth";
import { prisma } from "@/lib/prisma";
import { clear, clientIp, hit, isBlocked, loginRules } from "@/lib/rate-limit";
import { googleEnabled } from "@/lib/google-config";
import { verificationRequired } from "@/lib/verification-config";
import { isUsableGoogleProfile, resolveGoogleUser } from "@/services/oauth.service";

// Compared against when the email is unknown, so response time does not reveal which emails exist.
const DUMMY_HASH = "$2b$12$Gd6ZrwYU8gYqy3IU.ELv.u9gZ/86GJ6ZUMfw/D.Ku0NdegrQ/g6x6";

/** Thrown when sign-in is paused for too many wrong guesses. The browser gets `code: "rate_limited"` and shows a clear message. */
class RateLimitedSignin extends CredentialsSignin {
  code = "rate_limited";
}

/** Correct password, but the email has not been confirmed yet. The form offers to resend the link. */
class EmailNotVerifiedSignin extends CredentialsSignin {
  code = "email_not_verified";
}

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
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw, request) {
        const parsed = loginSchema.safeParse(raw);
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
        // Checked only AFTER the password is right, so this answer never reveals anything to someone guessing.
        if (verificationRequired() && !user.emailVerifiedAt) throw new EmailNotVerifiedSignin();
        return { id: user.id, name: user.name, email: user.email };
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
