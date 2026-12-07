import { enforce } from "@/lib/rate-limit";

/** Sensitive security actions are limited per person (not just per device), so they cannot be hammered from many places. */
export const limitSecurity = (userId: string) => enforce([{ scope: "security:user", id: userId, limit: 20, windowSec: 15 * 60 }]);
