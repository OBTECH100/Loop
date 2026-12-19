import nodemailer from "nodemailer";

/**
 * Email is optional. Set SMTP_HOST and MAIL_FROM (plus SMTP_USER / SMTP_PASS if your server needs a login) and password
 * reset links are emailed. Without them LOOP falls back to the admin-assisted reset, so nothing breaks.
 */
/** An .env value with stray spaces around it (easy to paste in by accident, impossible to see) still works. */
const env = (name: string) => process.env[name]?.trim() ?? "";

export const mailConfigured = () => !!(env("SMTP_HOST") && env("MAIL_FROM"));

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Gmail shows app passwords as four groups with spaces ("abcd efgh ijkl mnop"). Google ignores the spaces, so strip them. */
const smtpPassword = () => {
  const pass = process.env.SMTP_PASS ?? "";
  return /gmail\.com|googlemail\.com/i.test(env("SMTP_HOST")) ? pass.replace(/\s+/g, "") : pass;
};

/** The connection to the mail server, built from SMTP_* settings. Exported so `npm run mail:test` checks the very same setup. */
export function smtpTransport() {
  const port = Number(env("SMTP_PORT") || 587);
  // 465 is implicit TLS; 587 starts plain and upgrades (STARTTLS). `secure` is only true for the first kind.
  const secure = env("SMTP_SECURE") ? env("SMTP_SECURE") === "true" : port === 465;
  const local = /^(localhost|127\.0\.0\.1|::1)$/.test(env("SMTP_HOST"));
  return nodemailer.createTransport({
    host: env("SMTP_HOST"),
    port,
    secure,
    // Never fall back to sending the login or the code in clear text if the upgrade to TLS fails (a local test server excepted).
    requireTLS: !secure && !local,
    auth: env("SMTP_USER") ? { user: env("SMTP_USER"), pass: smtpPassword() } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
}
const createTransport = smtpTransport;

/** Turns a mail-server failure into plain advice for the person setting it up. */
export function describeMailError(err: unknown): string {
  const e = err as { code?: string; responseCode?: number; response?: string; message?: string };
  const host = `${env("SMTP_HOST") || "the mail server"}:${env("SMTP_PORT") || 587}`;
  const text = `${e?.response ?? ""} ${e?.message ?? ""}`;
  if (e?.code === "EAUTH" || e?.responseCode === 535 || e?.responseCode === 534 || /Application-specific password|Username and Password not accepted/i.test(text))
    return "The mail server refused the login. For Gmail: turn on 2-Step Verification, create an App password (16 characters), use it as SMTP_PASS, and set SMTP_USER to your full Gmail address. Your normal Gmail password will not work.";
  if (["ENOTFOUND", "EDNS", "EAI_AGAIN"].includes(e?.code ?? ""))
    return `Your computer could not look up ${host.split(":")[0]} (an internet or DNS problem, not a mistake in .env, if the name is spelled right). Try: 1) check you are online; 2) set Windows DNS to 8.8.8.8 and 1.1.1.1, then run "ipconfig /flushdns"; 3) turn off any VPN or proxy; 4) try a phone hotspot. To test, run: nslookup ${host.split(":")[0]}`;
  if (["ECONNREFUSED", "ETIMEDOUT", "ECONNECTION", "ESOCKET", "ECONNRESET"].includes(e?.code ?? ""))
    return `Could not connect to ${host}. Check SMTP_HOST and SMTP_PORT, your internet connection, and that a firewall or antivirus is not blocking the port.`;
  if (/wrong version number|ssl3_get_record|STARTTLS|greeting never received/i.test(text))
    return "Secure-connection mismatch. Use port 587 with SMTP_SECURE unset (or \"false\"), or port 465 with SMTP_SECURE=\"true\".";
  if (e?.code === "EENVELOPE" || e?.responseCode === 550 || e?.responseCode === 553) return "The mail server refused the sender or the recipient address. Check MAIL_FROM (for Gmail it must be your own address) and the address you sent to.";
  return e?.message ?? "Unknown mail error.";
}

export async function sendPasswordResetEmail(input: { to: string; name: string; url: string; expiresMinutes: number }): Promise<void> {
  const transport = createTransport();
  const first = input.name.trim().split(/\s+/)[0] || "there";
  await transport.sendMail({
    from: env("MAIL_FROM"),
    to: input.to,
    subject: "Reset your LOOP password",
    text:
      `Hi ${first},\n\nSomeone asked to reset the password for your LOOP account. Open this link to choose a new one:\n\n${input.url}\n\n` +
      `The link works once and expires in ${input.expiresMinutes} minutes. If you did not ask for this, you can ignore this email; your password stays the same.\n`,
    html:
      `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;color:#1c1b29">` +
      `<h2 style="margin:0 0 12px">Reset your password</h2>` +
      `<p>Hi ${escapeHtml(first)},</p>` +
      `<p>Someone asked to reset the password for your LOOP account. Choose a new one here:</p>` +
      `<p style="margin:24px 0"><a href="${escapeHtml(input.url)}" style="background:#5b4fd6;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">Reset password</a></p>` +
      `<p style="font-size:13px;color:#555">The link works once and expires in ${input.expiresMinutes} minutes. If you did not ask for this, ignore this email; your password stays the same.</p>` +
      `</div>`,
  });
}

export async function sendVerificationCodeEmail(input: { to: string; name: string; code: string; expiresMinutes: number }): Promise<void> {
  const first = input.name.trim().split(/\s+/)[0] || "there";
  await createTransport().sendMail({
    from: env("MAIL_FROM"),
    to: input.to,
    subject: `${input.code} is your LOOP verification code`,
    text:
      `Hi ${first},\n\nWelcome to LOOP. Your verification code is:\n\n    ${input.code}\n\n` +
      `Enter it on the verification page to finish creating your account. It expires in ${input.expiresMinutes} minutes. ` +
      `If you did not create a LOOP account, ignore this email. Never share this code with anyone.\n`,
    html:
      `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;color:#1c1b29">` +
      `<h2 style="margin:0 0 12px">Verify your email</h2>` +
      `<p>Hi ${escapeHtml(first)}, welcome to LOOP. Enter this code to finish creating your account:</p>` +
      `<p style="margin:24px 0;font-size:34px;font-weight:700;letter-spacing:10px;background:#f4f3fb;border-radius:10px;padding:16px;text-align:center">${escapeHtml(input.code)}</p>` +
      `<p style="font-size:13px;color:#555">It expires in ${input.expiresMinutes} minutes. If you did not create a LOOP account, ignore this email. Never share this code with anyone.</p>` +
      `</div>`,
  });
}
