import { Role } from "@prisma/client";

/**
 * Single source of truth for authorization. Every API route names ONE permission and the
 * `withAuth` wrapper enforces it on the server. UI code may import `can()` only to decide
 * what to *show* — never as the security boundary.
 */
export const PERMISSIONS = {
  "workspace:read": [Role.ADMIN, Role.ANALYST, Role.VIEWER],
  "workspace:update": [Role.ADMIN],
  "members:read": [Role.ADMIN],
  "members:manage": [Role.ADMIN],
  "feedback:read": [Role.ADMIN, Role.ANALYST, Role.VIEWER],
  "feedback:write": [Role.ADMIN, Role.ANALYST], // create, edit, status, delete, import, simulate
  "feedback:classify": [Role.ADMIN, Role.ANALYST],
  "analytics:read": [Role.ADMIN, Role.ANALYST, Role.VIEWER],
  "themes:read": [Role.ADMIN, Role.ANALYST, Role.VIEWER],
  "ai:ask": [Role.ADMIN, Role.ANALYST, Role.VIEWER], // read-only AI
  "ai:run": [Role.ADMIN, Role.ANALYST], // clustering / embeddings jobs
  "reports:read": [Role.ADMIN, Role.ANALYST, Role.VIEWER],
  "reports:create": [Role.ADMIN, Role.ANALYST],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}
