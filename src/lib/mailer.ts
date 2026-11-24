import nodemailer from "nodemailer";

/**
 * Email is optional. Set SMTP_HOST and MAIL_FROM (plus SMTP_USER / SMTP_PASS if your server needs a login) and password
 * reset links are emailed. Without them LOOP falls back to the admin-assisted reset, so nothing breaks.
 */
export const mailConfigured = () => !!(process.env.SMTP_HOST && process.env.MAIL_FROM);

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function createTransport() {
  const port = Number(process.env.SMTP_PORT ?? 587);
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    // 465 is implicit TLS; 587 starts plain and upgrades (STARTTLS), which nodemailer does automatically.
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === "true" : port === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS ?? "" } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
}

export async function sendPasswordResetEmail(input: { to: string; name: string; url: string; expiresMinutes: number }): Promise<void> {
  const transport = createTransport();
  const first = input.name.trim().split(/\s+/)[0] || "there";
  await transport.sendMail({
    from: process.env.MAIL_FROM,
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

export async function sendVerificationEmail(input: { to: string; name: string; url: string; expiresHours: number }): Promise<void> {
  const first = input.name.trim().split(/\s+/)[0] || "there";
  await createTransport().sendMail({
    from: process.env.MAIL_FROM,
    to: input.to,
    subject: "Confirm your email for LOOP",
    text:
      `Hi ${first},\n\nWelcome to LOOP. Please confirm this email address by opening the link below:\n\n${input.url}\n\n` +
      `The link works once and expires in ${input.expiresHours} hours. If you did not create a LOOP account, you can ignore this email.\n`,
    html:
      `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;color:#1c1b29">` +
      `<h2 style="margin:0 0 12px">Confirm your email</h2>` +
      `<p>Hi ${escapeHtml(first)},</p>` +
      `<p>Welcome to LOOP. Please confirm this email address so you can sign in:</p>` +
      `<p style="margin:24px 0"><a href="${escapeHtml(input.url)}" style="background:#5b4fd6;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">Confirm email</a></p>` +
      `<p style="font-size:13px;color:#555">The link works once and expires in ${input.expiresHours} hours. If you did not create a LOOP account, ignore this email.</p>` +
      `</div>`,
  });
}
