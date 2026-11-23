import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "@/lib/redirect";
import { authConfig } from "@/lib/auth.config";

describe("safeRedirectPath (post-login destination)", () => {
  it("keeps same-site paths, including the query string", () => {
    expect(safeRedirectPath("/inbox?status=NEW&page=2")).toBe("/inbox?status=NEW&page=2");
    expect(safeRedirectPath("/themes/abc")).toBe("/themes/abc");
  });

  it("accepts the absolute URL Auth.js writes only when it is on our own host, and keeps just the path", () => {
    expect(safeRedirectPath("http://localhost:3001/reports/xyz?x=1", "localhost:3001")).toBe("/reports/xyz?x=1");
    expect(safeRedirectPath("http://evil.example/reports", "localhost:3001")).toBe("/dashboard");
    expect(safeRedirectPath("http://localhost:3001/reports")).toBe("/dashboard"); // host unknown, so refuse
  });

  it.each([
    ["//evil.example", "protocol-relative"],
    ["/\\evil.example", "backslash trick"],
    ["javascript:alert(1)", "script scheme"],
    ["https://evil.example", "other site"],
    ["inbox", "not rooted"],
    ["/ok\nSet-Cookie: x=1", "control characters"],
    ["", "empty"],
    ["/login", "auth screen"],
    ["/register?x=1", "auth screen with query"],
    ["/api/auth/signout", "API route"],
  ])("falls back to the dashboard for %s (%s)", (input) => expect(safeRedirectPath(input, "localhost:3001")).toBe("/dashboard"));

  it("ignores non-strings and honours a custom fallback", () => {
    expect(safeRedirectPath(undefined)).toBe("/dashboard");
    expect(safeRedirectPath(["/inbox"] as unknown)).toBe("/dashboard");
    expect(safeRedirectPath(null, undefined, "/")).toBe("/");
  });
});

describe("middleware authorized() callback", () => {
  const run = (signedIn: boolean, path: string) =>
    authConfig.callbacks.authorized({
      auth: signedIn ? ({ user: { id: "u1" } } as never) : null,
      request: { nextUrl: new URL(`http://localhost${path}`) } as never,
    });

  it("blocks signed-out visitors from every protected area", () => {
    for (const p of ["/dashboard", "/inbox", "/inbox/123", "/settings", "/analytics", "/themes", "/ask-loop", "/reports", "/admin"])
      expect(run(false, p)).toBe(false);
  });

  it("lets signed-in visitors into protected areas", () => expect(run(true, "/dashboard")).toBe(true));

  it("never redirects away from /login or /register by itself (a stale cookie must not cause a redirect loop)", () => {
    for (const p of ["/login", "/register", "/forgot-password"]) {
      expect(run(true, p)).toBe(true);
      expect(run(false, p)).toBe(true);
    }
  });

  it("leaves public pages open", () => expect(run(false, "/")).toBe(true));
});
