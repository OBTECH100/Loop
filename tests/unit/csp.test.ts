import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { buildCsp, newNonce } from "@/lib/csp";
import middleware from "@/middleware";

const directive = (csp: string, name: string) => csp.split("; ").find((d) => d.startsWith(`${name} `)) ?? "";

describe("Content-Security-Policy", () => {
  const csp = buildCsp("abc123", false);

  it("lets scripts run only with the request's nonce: no 'unsafe-inline', no 'unsafe-eval' in production", () => {
    const script = directive(csp, "script-src");
    expect(script).toContain("'nonce-abc123'");
    expect(script).toContain("'strict-dynamic'");
    expect(script).not.toContain("'unsafe-inline'");
    expect(script).not.toContain("'unsafe-eval'");
  });

  it("blocks framing, plugins, base-tag injection, third-party form posts and third-party connections", () => {
    expect(directive(csp, "frame-ancestors")).toBe("frame-ancestors 'none'");
    expect(directive(csp, "object-src")).toBe("object-src 'none'");
    expect(directive(csp, "base-uri")).toBe("base-uri 'self'");
    expect(directive(csp, "form-action")).toBe("form-action 'self'");
    expect(directive(csp, "connect-src")).toBe("connect-src 'self'");
    expect(directive(csp, "default-src")).toBe("default-src 'self'");
  });

  it("only development relaxes it (React refresh needs eval and a websocket)", () => {
    const dev = buildCsp("abc123", true);
    expect(directive(dev, "script-src")).toContain("'unsafe-eval'");
    expect(directive(dev, "connect-src")).toContain("ws:");
    expect(csp).not.toContain("ws:");
  });

  it("nonces are unpredictable and unique", () => {
    const seen = new Set(Array.from({ length: 200 }, () => newNonce()));
    expect(seen.size).toBe(200);
    expect([...seen][0]).toMatch(/^[A-Za-z0-9+/=]{40,}$/);
  });

  it("the middleware attaches a fresh policy to every page response and passes the nonce on to Next.js", async () => {
    const a = await middleware(new NextRequest("http://localhost:3000/"));
    const b = await middleware(new NextRequest("http://localhost:3000/"));
    const nonceOf = (r: Response) => /'nonce-([^']+)'/.exec(r.headers.get("content-security-policy") ?? "")?.[1];
    expect(nonceOf(a)).toBeTruthy();
    expect(nonceOf(a)).not.toBe(nonceOf(b));
    expect(a.headers.get("x-middleware-request-x-nonce")).toBe(nonceOf(a)); // what Next.js stamps on its inline scripts
    expect(a.headers.get("x-middleware-request-content-security-policy")).toBe(a.headers.get("content-security-policy"));
  });

  it("redirects do not need (and do not carry) a policy", async () => {
    const r = await middleware(new NextRequest("http://localhost:3000/dashboard"));
    expect(r.status).toBe(307);
    expect(r.headers.get("content-security-policy")).toBeNull();
  });
});
