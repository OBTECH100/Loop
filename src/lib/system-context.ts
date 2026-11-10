import { Role } from "@prisma/client";
import type { AuthContext } from "@/lib/session";

/** Identity for background jobs (cron). It is only ever created for a workspace id read from the database. */
export const systemContext = (workspaceId: string): AuthContext => ({
  userId: "system:cron",
  workspaceId,
  role: Role.ADMIN,
  name: "LOOP scheduler",
  email: "",
});
