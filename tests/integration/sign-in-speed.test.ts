import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));

import { makeWorkspace, resetDb, testPrisma } from "../helpers/db";
import { handlers } from "@/lib/auth";

const BASE = "http://localhost:3000";
const cookieHeader = (res: Response) => res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
async function signIn(email: string, password: string, ip: string) {
  const csrfRes = await handlers.GET(new NextRequest(`${BASE}/api/auth/csrf`));
  const { csrfToken } = await csrfRes.json();
  const res = await handlers.POST(
    new NextRequest(`${BASE}/api/auth/callback/credentials`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", cookie: cookieHeader(csrfRes), "x-forwarded-for": ip },
      body: new URLSearchParams({ csrfToken, email, password, json: "true" }),
    }),
  );
  return /authjs\.session-token=/.test(cookieHeader(res));
}

describe("an account created at a higher hash cost is made quicker on your own computer, once", () => {
  let user: { id: string; email: string };
  beforeEach(async () => {
    await resetDb();
    user = (await makeWorkspace("Speed")).analyst;
    await testPrisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash("Password123", 12) } });
    vi.stubEnv("BCRYPT_COST", "");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("a successful sign-in on your own computer re-hashes it at cost 10, and the same password keeps working", async () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(await signIn(user.email, "Password123", "198.51.100.31")).toBe(true);
    const hash = (await testPrisma.user.findUniqueOrThrow({ where: { id: user.id } })).passwordHash;
    expect(bcrypt.getRounds(hash)).toBe(10);
    expect(await signIn(user.email, "Password123", "198.51.100.32")).toBe(true);
  });

  it("a WRONG password never triggers a re-hash", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const before = (await testPrisma.user.findUniqueOrThrow({ where: { id: user.id } })).passwordHash;
    expect(await signIn(user.email, "not-the-password", "198.51.100.33")).toBe(false);
    expect((await testPrisma.user.findUniqueOrThrow({ where: { id: user.id } })).passwordHash).toBe(before);
  });

  it("a real deployment keeps cost 12 untouched", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_URL", "https://loop.example.com");
    expect(await signIn(user.email, "Password123", "198.51.100.34")).toBe(true);
    expect(bcrypt.getRounds((await testPrisma.user.findUniqueOrThrow({ where: { id: user.id } })).passwordHash)).toBe(12);
  });
});
