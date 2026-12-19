/**
 * Recovery for the case no admin can log in (for example the only admin forgot their password):
 *   npm run reset-password -- someone@example.com
 * Sets a new random temporary password for that account and prints it once. Needs DATABASE_URL (from .env).
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { generateTemporaryPassword } from "../src/lib/temp-password";

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) {
    console.error("Usage: npm run reset-password -- someone@example.com");
    process.exit(1);
  }
  const prisma = new PrismaClient();
  try {
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true } });
    if (!user) {
      console.error(`No account found for ${email}.`);
      process.exit(1);
    }
    const temporaryPassword = generateTemporaryPassword();
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(temporaryPassword, 12) } });
    await prisma.passwordResetRequest.updateMany({ where: { userId: user.id, resolvedAt: null }, data: { resolvedAt: new Date() } });
    console.log(
      `New temporary password for ${user.name} <${email}>:\n\n  ${temporaryPassword}\n\nLog in with it, then change it in Settings.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
