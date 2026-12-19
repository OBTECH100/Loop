import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { SMTPServer } from "smtp-server";
import { simpleParser, type ParsedMail } from "mailparser";

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));

import { makeWorkspace, resetDb, testPrisma } from "../helpers/db";
import { handlers } from "@/lib/auth";
import { POST as register } from "@/app/api/auth/register/route";
import { describeMailError, mailConfigured, sendVerificationCodeEmail, smtpTransport } from "@/lib/mailer";
import { issueEmailCode } from "@/services/email-verification.service";
import { requestPasswordResetLink, resetPasswordWithToken } from "@/services/password-reset.service";

// A tiny mail server that speaks real SMTP (with a login) so the code is sent over a genuine connection, no internet needed.
const USER = "loop@test.local";
const PASS = "abcdefghijklmnop";
const inbox: ParsedMail[] = [];
let server: SMTPServer;
let port = 0;

beforeAll(async () => {
  server = new SMTPServer({
    authOptional: false,
    allowInsecureAuth: true,
    disabledCommands: ["STARTTLS"],
    onAuth(auth, _session, cb) {
      if (auth.username === USER && auth.password === PASS) cb(null, { user: USER });
      else cb(new Error("535 5.7.8 Username and Password not accepted"));
    },
    onData(stream, _session, cb) {
      simpleParser(stream).then((mail) => {
        inbox.push(mail);
        cb();
      }, cb);
    },
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = (server.server.address() as { port: number }).port;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

const useMail = (pass = PASS) => {
  vi.stubEnv("SMTP_HOST", "127.0.0.1");
  vi.stubEnv("SMTP_PORT", String(port));
  vi.stubEnv("SMTP_USER", USER);
  vi.stubEnv("SMTP_PASS", pass);
  vi.stubEnv("MAIL_FROM", `LOOP <${USER}>`);
  vi.stubEnv("REQUIRE_EMAIL_VERIFICATION", "");
};
const lastMail = () => inbox[inbox.length - 1]!;
const BASE = "http://localhost:3000";
const cookieHeader = (res: Response) => res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
let n = 0;
const post = (url: string, body: unknown) =>
  new Request(`http://localhost${url}`, { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": `198.18.0.${++n % 250}` }, body: JSON.stringify(body) });
async function codeSignIn(email: string, code: string) {
  const csrfRes = await handlers.GET(new NextRequest(`${BASE}/api/auth/csrf`));
  const { csrfToken } = await csrfRes.json();
  const res = await handlers.POST(
    new NextRequest(`${BASE}/api/auth/callback/email-code`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", cookie: cookieHeader(csrfRes), "x-forwarded-for": "198.18.1.1" },
      body: new URLSearchParams({ csrfToken, email, code, json: "true" }),
    }),
  );
  return /authjs\.session-token=/.test(cookieHeader(res));
}

describe("a real email is sent over SMTP", () => {
  beforeEach(() => {
    inbox.length = 0;
    useMail();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("is considered configured only with a host AND a sender", () => {
    expect(mailConfigured()).toBe(true);
    vi.stubEnv("MAIL_FROM", "");
    expect(mailConfigured()).toBe(false);
  });

  it("delivers the verification code: right sender and recipient, the code in the subject, plain text and HTML", async () => {
    await sendVerificationCodeEmail({ to: "ada@example.com", name: "Ada Lovelace", code: "482916", expiresMinutes: 10 });
    const mail = lastMail();
    expect(mail.from?.value[0]?.address).toBe(USER);
    expect(mail.to).toMatchObject({ value: [{ address: "ada@example.com" }] });
    expect(mail.subject).toBe("482916 is your LOOP verification code");
    expect(mail.text).toContain("482916");
    expect(mail.text).toContain("10 minutes");
    expect(mail.text).toContain("Hi Ada");
    expect(mail.html).toContain("482916");
  });

  it("a name cannot inject markup into the email", async () => {
    await sendVerificationCodeEmail({ to: "x@example.com", name: '<img src=x onerror=alert(1)> Mallory', code: "111111", expiresMinutes: 10 });
    expect(String(lastMail().html)).not.toContain("<img");
    expect(String(lastMail().html)).toContain("&lt;img");
  });

  it("sign-up emails the code; the on-screen code is NOT returned; entering the emailed code signs the person in", async () => {
    await resetDb();
    const res = await register(post("/api/auth/register", { name: "Grace Hopper", email: "grace@navy.test", password: "Compiler-1952x", workspaceName: "Navy" }));
    const { data } = await res.json();
    expect(res.status).toBe(201);
    expect(data).toMatchObject({ verificationRequired: true, emailSent: true });
    expect(data.devCode).toBeUndefined(); // with real email the on-screen box is gone

    expect(inbox).toHaveLength(1);
    expect(inbox[0]!.to).toMatchObject({ value: [{ address: "grace@navy.test" }] });
    const code = inbox[0]!.subject!.match(/^(\d{6}) is your LOOP/)![1]!;
    expect(await codeSignIn("grace@navy.test", "000000".replace(/0/g, code === "000000" ? "1" : "0"))).toBe(false);
    expect(await codeSignIn("grace@navy.test", code)).toBe(true);
    expect((await testPrisma.user.findUniqueOrThrow({ where: { email: "grace@navy.test" } })).emailVerifiedAt).not.toBeNull();
  });

  it("the password-reset email carries a working link", async () => {
    await resetDb();
    const u = (await makeWorkspace("Mail")).analyst;
    expect(await requestPasswordResetLink(u.email)).toEqual({}); // nothing handed back on screen
    expect(inbox).toHaveLength(1);
    expect(inbox[0]!.subject).toBe("Reset your LOOP password");
    const link = String(inbox[0]!.text).match(/https?:\/\/\S+\/reset-password\?token=[\w-]+/)![0];
    await expect(resetPasswordWithToken(new URL(link).searchParams.get("token")!, "Fresh-pass-12345")).resolves.toBeUndefined();
  });
});

describe("when the mail setup is wrong", () => {
  const user = { id: "u1", name: "Wrong Pass", email: "wp@example.com" };
  beforeEach(async () => {
    inbox.length = 0;
    await resetDb();
    const w = await makeWorkspace("Wrong");
    Object.assign(user, { id: w.analyst.id, email: w.analyst.email });
    useMail("not-the-app-password");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("a refused login is explained in plain words (App password, full address)", async () => {
    await expect(smtpTransport().verify()).rejects.toMatchObject({ code: "EAUTH" });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    await issueEmailCode(user);
    expect(String(spy.mock.calls[0]?.[0])).toMatch(/App password/);
    expect(String(spy.mock.calls[0]?.[0])).not.toContain("not-the-app-password"); // never logs the secret
    spy.mockRestore();
    expect(inbox).toHaveLength(0);
  });

  it("in production nothing leaks and the person is told to use Resend", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await issueEmailCode(user)).toEqual({ sent: false });
    vi.restoreAllMocks();
  });

  it("under `next dev` the code is shown on screen as a fallback, so a typo in .env never leaves you stuck", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "info").mockImplementation(() => {});
    const result = await issueEmailCode(user);
    expect(result.sent).toBe(false);
    expect(result.devCode).toMatch(/^\d{6}$/);
    vi.restoreAllMocks();
  });
});

describe("mail settings", () => {
  afterEach(() => vi.unstubAllEnvs());
  const opts = () => (smtpTransport() as unknown as { options: Record<string, unknown> & { auth?: { pass: string } } }).options;

  it("strips the spaces Google puts in app passwords, for Gmail only", () => {
    vi.stubEnv("SMTP_USER", "me@gmail.com");
    vi.stubEnv("SMTP_PASS", "abcd efgh ijkl mnop");
    vi.stubEnv("SMTP_HOST", "smtp.gmail.com");
    expect(opts().auth?.pass).toBe("abcdefghijklmnop");
    vi.stubEnv("SMTP_HOST", "smtp.other-provider.com");
    expect(opts().auth?.pass).toBe("abcd efgh ijkl mnop"); // another provider's password may legitimately contain spaces
  });

  it("port 587 requires the upgrade to TLS (never sends the login in clear text); 465 is implicit TLS; local test servers are exempt", () => {
    vi.stubEnv("SMTP_HOST", "smtp.gmail.com");
    vi.stubEnv("SMTP_PORT", "587");
    expect(opts()).toMatchObject({ secure: false, requireTLS: true });
    vi.stubEnv("SMTP_PORT", "465");
    expect(opts()).toMatchObject({ secure: true, requireTLS: false });
    vi.stubEnv("SMTP_HOST", "127.0.0.1");
    vi.stubEnv("SMTP_PORT", "1025");
    expect(opts()).toMatchObject({ secure: false, requireTLS: false });
  });

  it("ignores stray spaces around .env values (invisible, and easy to paste in by accident)", () => {
    vi.stubEnv("SMTP_HOST", " smtp.gmail.com ");
    vi.stubEnv("MAIL_FROM", "  LOOP <me@gmail.com> ");
    vi.stubEnv("SMTP_USER", " me@gmail.com ");
    vi.stubEnv("SMTP_PORT", " 587 ");
    expect(mailConfigured()).toBe(true);
    expect(opts()).toMatchObject({ host: "smtp.gmail.com", port: 587, auth: { user: "me@gmail.com" } });
    vi.stubEnv("SMTP_HOST", "   ");
    expect(mailConfigured()).toBe(false);
  });

  it("explains each common failure in plain words", () => {
    vi.stubEnv("SMTP_HOST", "smtp.gmail.com");
    expect(describeMailError({ code: "EAUTH", message: "Invalid login" })).toMatch(/App password/);
    expect(describeMailError({ responseCode: 534, response: "534-5.7.9 Application-specific password required" })).toMatch(/App password/);
    for (const code of ["ENOTFOUND", "EDNS", "EAI_AGAIN"]) expect(describeMailError({ code })).toMatch(/could not look up smtp\.gmail\.com.*nslookup smtp\.gmail\.com/);
    for (const code of ["ECONNREFUSED", "ETIMEDOUT", "ECONNECTION", "ESOCKET"]) expect(describeMailError({ code })).toMatch(/Could not connect to smtp\.gmail\.com:587/);
    expect(describeMailError({ message: "error:0A00010B:SSL routines:ssl3_get_record:wrong version number" })).toMatch(/port 587/);
    expect(describeMailError({ code: "EENVELOPE" })).toMatch(/MAIL_FROM/);
    expect(describeMailError(new Error("something odd"))).toBe("something odd");
  });
});
