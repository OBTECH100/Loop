import { mailConfigured } from "@/lib/mailer";

/**
 * Is a confirmed email required to sign in?
 *  - Email service configured (SMTP_*): yes, unless REQUIRE_EMAIL_VERIFICATION="false".
 *  - No email service: no. There would be no way to deliver the link, so requiring it would lock everyone out.
 *  - Local testing without email: set REQUIRE_EMAIL_VERIFICATION="true" under `npm run dev`; the link is shown on screen.
 */
export function verificationRequired(): boolean {
  const flag = process.env.REQUIRE_EMAIL_VERIFICATION;
  if (flag === "false") return false;
  if (mailConfigured()) return true;
  return flag === "true" && process.env.NODE_ENV === "development";
}
