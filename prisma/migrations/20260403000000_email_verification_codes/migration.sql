-- Confirmation moves from emailed links to 6-digit codes. Any link still outstanding can no longer be used.
DELETE FROM "EmailVerificationToken";

-- AlterTable
ALTER TABLE "EmailVerificationToken" ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 0;
