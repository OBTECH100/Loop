import { describe, expect, it } from "vitest";
import { Role } from "@prisma/client";
import { PERMISSIONS, can, type Permission } from "@/lib/permissions";

const perms = Object.keys(PERMISSIONS) as Permission[];

describe("permission matrix", () => {
  it("VIEWER never gets a write, manage, create, classify or run permission", () => {
    for (const p of perms) {
      if (/:(write|manage|create|classify|run|update)$/.test(p)) expect(can(Role.VIEWER, p), p).toBe(false);
    }
  });
  it("VIEWER can read feedback, analytics, themes, reports and ask", () => {
    for (const p of ["feedback:read", "analytics:read", "themes:read", "reports:read", "ai:ask"] as const)
      expect(can(Role.VIEWER, p)).toBe(true);
  });
  it("ANALYST can write feedback and create reports but cannot manage members or the workspace", () => {
    expect(can(Role.ANALYST, "feedback:write")).toBe(true);
    expect(can(Role.ANALYST, "reports:create")).toBe(true);
    expect(can(Role.ANALYST, "members:manage")).toBe(false);
    expect(can(Role.ANALYST, "members:read")).toBe(false);
    expect(can(Role.ANALYST, "workspace:update")).toBe(false);
  });
  it("ADMIN has every permission", () => {
    for (const p of perms) expect(can(Role.ADMIN, p), p).toBe(true);
  });
});
