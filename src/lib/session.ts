import { cache } from "react";
import { Role } from "@prisma/client";
import { getSessionUserId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export interface AuthContext {
  userId: string;
  workspaceId: string;
  role: Role;
  name: string;
  email: string;
}

/**
 * Resolves the caller from the signed session cookie, then RE-READS workspace and role from
 * the database. The browser/JWT only proves *who* the user is; what they may do is always
 * current, so a demoted or removed member loses access on their very next request.
 */
<<<<<<< HEAD
export async function getAuthContext(): Promise<AuthContext | null> {
  const userId = await getSessionUserId();
=======
async function resolveAuthContext(): Promise<AuthContext | null> {
  const session = await auth();
  const userId = session?.user?.id;
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
  if (!userId) return null;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, workspaceId: true, role: true, name: true, email: true, passwordChangedAt: true },
  });
  if (!user) return null;
  // A password reset ends every session that was signed in before it. Seconds, not milliseconds, so signing in right
  // after the reset is never mistaken for an old session.
  if (user.passwordChangedAt && (session.authAt ?? 0) < Math.floor(user.passwordChangedAt.getTime() / 1000)) return null;
  return { userId: user.id, workspaceId: user.workspaceId, role: user.role, name: user.name, email: user.email };
}

/**
 * The layout and the page both ask "who is this?" for the same request. React's cache() makes that one session decode and one
 * database lookup per request instead of two. (Outside a rendering request, for example in tests, it simply runs every time.)
 */
export const getAuthContext: () => Promise<AuthContext | null> = typeof cache === "function" ? cache(resolveAuthContext) : resolveAuthContext;
