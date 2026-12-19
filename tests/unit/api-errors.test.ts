import { describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));
vi.mock("@/lib/auth", async () => (await import("../helpers/http")).authMock());

import { errorResponse } from "@/lib/api";

describe("errorResponse for setup problems", () => {
  it("an unreachable database is a clear 503 that says what to do, with no stack or connection details", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = errorResponse(new Prisma.PrismaClientInitializationError("Can't reach database server at `localhost:5433`", "5.22.0"));
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error.code).toBe("DATABASE_UNAVAILABLE");
    expect(body.error.message).toMatch(/docker compose up -d/);
    expect(JSON.stringify(body)).not.toMatch(/5433|localhost/);
    spy.mockRestore();
  });

  it("a stale Prisma client is still a 500 to the visitor, but the terminal says exactly how to fix it", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = errorResponse(new Prisma.PrismaClientValidationError("Unknown argument `attempts`. Available options are marked with ?.", { clientVersion: "5.22.0" }));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toMatch(/attempts|Prisma/);
    expect(spy.mock.calls.some((c) => /npx prisma generate/.test(String(c[0])))).toBe(true);
    spy.mockRestore();
  });
});
