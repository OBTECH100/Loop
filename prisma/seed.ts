import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { DEMO_USERS, seedDemoWorkspace } from "./seed-demo";

const prisma = new PrismaClient();

seedDemoWorkspace(prisma)
  .then((r) => {
    console.log(`Seeded demo workspace: ${r.users} users, ${r.feedbackCount} feedback records.`);
    for (const u of DEMO_USERS) console.log(`  ${u.role.padEnd(8)} ${u.email}  /  ${u.password}`);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
