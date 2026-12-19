import { PrismaClient, Role, Channel } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import bcrypt from "bcryptjs";
import { feedbackHash } from "@/lib/server-utils";

const url = process.env.DATABASE_URL!;
if (!/loop_test|_test/.test(url)) throw new Error("Refusing to run tests against a non-test database.");

export const testPrisma: PrismaClient =
  process.env.LOOP_TEST_WASM === "1"
    ? new PrismaClient({ adapter: new PrismaPg(new pg.Pool({ connectionString: url })) })
    : new PrismaClient();

export async function resetDb() {
  await testPrisma.$executeRawUnsafe(
<<<<<<< HEAD
    'TRUNCATE "FeedbackTheme","Embedding","Report","Theme","Feedback","User","Workspace","RateLimit" RESTART IDENTITY CASCADE',
=======
    'TRUNCATE "FeedbackTheme","Embedding","Report","PasswordResetRequest","PasswordResetToken","EmailVerificationToken","RateLimit","Theme","Feedback","User","Workspace" RESTART IDENTITY CASCADE',
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
  );
}

let counter = 0;
export async function makeWorkspace(name: string) {
  const n = ++counter;
  const passwordHash = bcrypt.hashSync("Password123", 4);
  const ws = await testPrisma.workspace.create({ data: { name, slug: `${name.toLowerCase()}-${n}` } });
  const mk = (role: Role) =>
    testPrisma.user.create({
      data: {
        name: `${name} ${role}`,
        email: `${role.toLowerCase()}.${n}@${name.toLowerCase()}.test`,
        passwordHash,
        role,
        workspaceId: ws.id,
      },
    });
  const [admin, analyst, viewer] = await Promise.all([mk(Role.ADMIN), mk(Role.ANALYST), mk(Role.VIEWER)]);
  return { ws, admin, analyst, viewer };
}

export async function makeFeedback(workspaceId: string, content: string, channel: Channel = Channel.SUPPORT_TICKET) {
  const submittedAt = new Date();
  return testPrisma.feedback.create({
    data: { workspaceId, content, channel, submittedAt, contentHash: feedbackHash(content, channel, undefined, submittedAt) },
  });
}
