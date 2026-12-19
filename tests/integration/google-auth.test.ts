import { beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));

// Imports are hoisted, so the keys must be set inside vi.hoisted: the provider list is built when @/lib/auth first loads.
vi.hoisted(() => {
  process.env.AUTH_GOOGLE_ID = "test-client-id.apps.googleusercontent.com";
  process.env.AUTH_GOOGLE_SECRET = "test-client-secret";
  process.env.AUTH_URL = "http://localhost:3001";
});

import { makeWorkspace, resetDb, testPrisma } from "../helpers/db";
import { isUsableGoogleProfile, resolveGoogleUser } from "@/services/oauth.service";
import { handlers, jwtCallback } from "@/lib/auth";
import { googleEnabled } from "@/lib/google-config";
import { oauthErrorMessage } from "@/lib/auth-errors";

const BASE = "http://localhost:3001";

describe("Google profile rules", () => {
  it("accepts only an address Google has verified", () => {
    expect(isUsableGoogleProfile({ email: "a@b.com", email_verified: true })).toBe(true);
    expect(isUsableGoogleProfile({ email: "a@b.com", email_verified: false })).toBe(false);
    expect(isUsableGoogleProfile({ email: "a@b.com" })).toBe(false);
    expect(isUsableGoogleProfile({ email: "a@b.com", email_verified: null })).toBe(false);
    expect(isUsableGoogleProfile({ email: "", email_verified: true })).toBe(false);
    expect(isUsableGoogleProfile({ email_verified: true })).toBe(false);
  });
});

describe("resolveGoogleUser (real database)", () => {
  beforeAll(resetDb);

  it("first sign-in creates a workspace and an ADMIN, named from the company domain", async () => {
    const r = await resolveGoogleUser({ email: "Dana@Acme.com", email_verified: true, name: "Dana Okoye" });
    expect(r.created).toBe(true);
    const user = await testPrisma.user.findUniqueOrThrow({ where: { id: r.id }, include: { workspace: true } });
    expect(user.email).toBe("dana@acme.com");
    expect(user.role).toBe("ADMIN");
    expect(user.name).toBe("Dana Okoye");
    expect(user.workspace.name).toBe("Acme");
  });

  it("a free-mail address gets a workspace named after the person", async () => {
    const r = await resolveGoogleUser({ email: "tobi@gmail.com", email_verified: true, name: "Tobi Adeyemi" });
    const user = await testPrisma.user.findUniqueOrThrow({ where: { id: r.id }, include: { workspace: true } });
    expect(user.workspace.name).toBe("Tobi's Workspace");
  });

  it("signing in again returns the same user and creates nothing new", async () => {
    const before = await testPrisma.workspace.count();
    const a = await resolveGoogleUser({ email: "dana@acme.com", email_verified: true, name: "Dana Okoye" });
    const b = await resolveGoogleUser({ email: "DANA@acme.com", email_verified: true, name: "Different Name" });
    expect(a.created).toBe(false);
    expect(b.id).toBe(a.id);
    expect(await testPrisma.workspace.count()).toBe(before);
  });

  it("an existing teammate (added by an admin, with a role) keeps their role and workspace instead of getting a new one", async () => {
    const { ws, analyst } = await makeWorkspace("Initech");
    const before = await testPrisma.workspace.count();
    const r = await resolveGoogleUser({ email: analyst.email, email_verified: true, name: "Whoever" });
    expect(r).toEqual({ id: analyst.id, created: false });
    const after = await testPrisma.user.findUniqueOrThrow({ where: { id: analyst.id } });
    expect(after.role).toBe("ANALYST");
    expect(after.workspaceId).toBe(ws.id);
    expect(await testPrisma.workspace.count()).toBe(before);
  });

  it("every new Google user is isolated in their own workspace", async () => {
    const a = await resolveGoogleUser({ email: "one@corp-a.com", email_verified: true, name: "One" });
    const b = await resolveGoogleUser({ email: "two@corp-b.com", email_verified: true, name: "Two" });
    const [ua, ub] = await Promise.all([a, b].map((x) => testPrisma.user.findUniqueOrThrow({ where: { id: x.id } })));
    expect(ua!.workspaceId).not.toBe(ub!.workspaceId);
  });

  it("two simultaneous first sign-ins produce one user and one workspace", async () => {
    const before = await testPrisma.workspace.count();
    const [x, y] = await Promise.all([
      resolveGoogleUser({ email: "race@racing.com", email_verified: true, name: "Race" }),
      resolveGoogleUser({ email: "race@racing.com", email_verified: true, name: "Race" }),
    ]);
    expect(x.id).toBe(y.id);
    expect(await testPrisma.user.count({ where: { email: "race@racing.com" } })).toBe(1);
    // the losing attempt rolled its workspace back, so only one was added
    expect(await testPrisma.workspace.count()).toBe(before + 1);
  });

  it("a Google user has no usable password: the stored hash matches no password the form could send", async () => {
    const u = await testPrisma.user.findUniqueOrThrow({ where: { email: "dana@acme.com" } });
    expect(u.passwordHash).toMatch(/^\$2[aby]\$/);
    for (const guess of ["", "password", "Password123", "dana@acme.com"]) expect(await bcrypt.compare(guess, u.passwordHash)).toBe(false);
  });
});

describe("jwtCallback", () => {
  it("after Google sign-in, the token carries OUR user id, not Google's", async () => {
    const token = await jwtCallback({
      token: {},
      user: { id: "google-sub-109876543210" },
      account: { provider: "google" },
      profile: { email: "jwt@jwtco.com", email_verified: true, name: "Jwt User" },
    });
    const user = await testPrisma.user.findUniqueOrThrow({ where: { email: "jwt@jwtco.com" } });
    expect(token.userId).toBe(user.id);
    expect(token.userId).not.toBe("google-sub-109876543210");
  });

  it("refuses to issue a token for an unverified Google email", async () => {
    await expect(
      jwtCallback({ token: {}, account: { provider: "google" }, profile: { email: "x@y.com", email_verified: false } }),
    ).rejects.toThrow();
    expect(await testPrisma.user.count({ where: { email: "x@y.com" } })).toBe(0);
  });

  it("credentials sign-in still uses the id from authorize()", async () => {
    expect((await jwtCallback({ token: {}, user: { id: "u_123" }, account: { provider: "credentials" } })).userId).toBe("u_123");
    expect((await jwtCallback({ token: { userId: "keep" } })).userId).toBe("keep"); // later requests leave it alone
  });
});

describe("Auth.js wiring (no network)", () => {
  const cookies = (res: Response) =>
    res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

  it("is enabled only when both keys exist", () => {
    expect(googleEnabled()).toBe(true);
    const id = process.env.AUTH_GOOGLE_ID;
    delete process.env.AUTH_GOOGLE_ID;
    expect(googleEnabled()).toBe(false);
    process.env.AUTH_GOOGLE_ID = id;
  });

  it("registers google next to credentials", async () => {
    const res = await handlers.GET(new NextRequest(`${BASE}/api/auth/providers`));
    const providers = await res.json();
    expect(Object.keys(providers).sort()).toEqual(["credentials", "email-code", "google"]);
    expect(providers.google.callbackUrl).toBe(`${BASE}/api/auth/callback/google`);
  });

  it("starting Google sign-in sends the browser to Google with our client id and callback", async () => {
    // Auth.js first downloads Google's public OpenID configuration. Serve a copy so the test needs no internet.
    const realFetch = globalThis.fetch;
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url === "https://accounts.google.com/.well-known/openid-configuration") {
        return Response.json({
          issuer: "https://accounts.google.com",
          authorization_endpoint: "https://accounts.google.com/o/oauth2/v2/auth",
          token_endpoint: "https://oauth2.googleapis.com/token",
          userinfo_endpoint: "https://openidconnect.googleapis.com/v1/userinfo",
          jwks_uri: "https://www.googleapis.com/oauth2/v3/certs",
          code_challenge_methods_supported: ["plain", "S256"],
        });
      }
      return realFetch(input, init);
    });
    try {
      await startGoogleSignIn();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  async function startGoogleSignIn() {
    const csrfRes = await handlers.GET(new NextRequest(`${BASE}/api/auth/csrf`));
    const { csrfToken } = await csrfRes.json();
    const res = await handlers.POST(
      new NextRequest(`${BASE}/api/auth/signin/google`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", cookie: cookies(csrfRes) },
        body: new URLSearchParams({ csrfToken, callbackUrl: `${BASE}/inbox` }),
      }),
    );
    const location = res.headers.get("location") ?? "";
    const url = new URL(location);
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(url.searchParams.get("client_id")).toBe(process.env.AUTH_GOOGLE_ID);
    expect(url.searchParams.get("redirect_uri")).toBe(`${BASE}/api/auth/callback/google`);
    expect(url.searchParams.get("scope")).toContain("email");
    // PKCE protects the round trip (the matching verifier is kept in a signed cookie), so a forged callback cannot be completed.
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("code_challenge")).toBeTruthy();
    expect(url.searchParams.get("scope")).toBe("openid profile email");
  }
});

describe("oauthErrorMessage", () => {
  it("explains a refusal, a generic failure, and says nothing when there is no error", () => {
    expect(oauthErrorMessage("AccessDenied")).toMatch(/verified email/);
    expect(oauthErrorMessage("OAuthCallbackError")).toMatch(/could not be completed/);
    expect(oauthErrorMessage(undefined)).toBeNull();
    expect(oauthErrorMessage("")).toBeNull();
    expect(oauthErrorMessage(["x"])).toBeNull();
  });
});
