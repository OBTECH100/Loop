import { prisma } from "@/lib/prisma";
import { twoFactorStatus, type TwoFactorStatus } from "@/services/two-factor.service";
import type { AuthContext } from "@/lib/session";

export interface SecurityOverview {
  emailVerified: boolean;
  twoFactor: TwoFactorStatus;
  deviceCount: number;
}

/** What the Security Center's checkup needs, for the caller only. */
export async function getSecurityOverview(ctx: AuthContext): Promise<SecurityOverview> {
  const [user, twoFactor, deviceCount] = await Promise.all([
    prisma.user.findUnique({ where: { id: ctx.userId }, select: { emailVerifiedAt: true } }),
    twoFactorStatus(ctx.userId),
    prisma.userSession.count({ where: { userId: ctx.userId } }),
  ]);
  return { emailVerified: !!user?.emailVerifiedAt, twoFactor, deviceCount };
}
