import { mailConfigured } from "@/lib/mailer";
import { isLocalRun } from "@/lib/runtime";

/**
 * Must a new account confirm its email with a code before it can sign in?
 *  - Yes by default.
 *  - REQUIRE_EMAIL_VERIFICATION="false" switches it off.
 *  - The one exception: PRODUCTION with no email service. No code could ever be delivered, so requiring it would lock
 *    every new person out. (Set SMTP_* and it is required there too.)
 * On your own computer (`npm run dev` or `npm run fast`) with no email service, the code is shown on the verification page
 * and printed in the terminal.
 */
export function verificationRequired(): boolean {
  if (process.env.REQUIRE_EMAIL_VERIFICATION === "false") return false;
  if (mailConfigured()) return true;
  return process.env.NODE_ENV !== "production" || isLocalRun();
}

/** On your own computer with no email server: the code is handed back so the flow can be tried without email. */
export const showCodeOnScreen = () => isLocalRun() && !mailConfigured();
