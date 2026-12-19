/**
 * Sends one real test email using the SMTP_* settings in .env, so you can confirm email works BEFORE signing up.
 *
 *   npm run mail:test                    (sends to SMTP_USER)
 *   npm run mail:test you@example.com    (sends to that address)
 */
import "dotenv/config";
import { describeMailError, sendVerificationCodeEmail, smtpTransport } from "../src/lib/mailer";

const need = ["SMTP_HOST", "MAIL_FROM"].filter((k) => !process.env[k]?.trim());
if (need.length) {
  console.error(`\n  Missing in .env: ${need.join(", ")}\n  Add them (see the "Email" block in .env.example), then run this again.\n`);
  process.exit(1);
}
const to = process.argv[2] ?? process.env.SMTP_USER?.trim();
if (!to) {
  console.error("\n  Say where to send it:  npm run mail:test you@example.com\n");
  process.exit(1);
}

const host = `${process.env.SMTP_HOST}:${process.env.SMTP_PORT ?? 587}`;
console.log(`\n  Connecting to ${host} as ${process.env.SMTP_USER || "(no login)"} ...`);

(async () => {
  try {
    await smtpTransport().verify();
    console.log("  Connected and logged in.");
    await sendVerificationCodeEmail({ to, name: "there", code: "123456", expiresMinutes: 10 });
    console.log(`  Sent a test email to ${to}. Check the inbox (and spam). It contains the sample code 123456.\n`);
  } catch (err) {
    console.error(`\n  FAILED: ${describeMailError(err)}\n`);
    process.exit(1);
  }
})();
