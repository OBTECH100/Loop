import bcrypt from "bcryptjs";
import { isLocalRun } from "@/lib/runtime";

/**
 * bcrypt work factor. 12 in real deployments. On your own computer 10 (still the minimum current guidance recommends):
 * bcryptjs is pure JavaScript, so cost 12 can take a second or more on a laptop and makes every sign-up and sign-in feel slow.
 * Override with BCRYPT_COST. The cost is stored inside each hash, so hashes made at different costs all keep working.
 */
export const bcryptCost = () => Number(process.env.BCRYPT_COST) || (isLocalRun() ? 10 : 12);

export const hashPassword = (plain: string) => bcrypt.hash(plain, bcryptCost());

/** A hash made at a HIGHER cost than this machine uses (for example an account created before this setting existed). */
export const costsMoreThanNeeded = (hash: string) => {
  try {
    return bcrypt.getRounds(hash) > bcryptCost();
  } catch {
    return false;
  }
};
