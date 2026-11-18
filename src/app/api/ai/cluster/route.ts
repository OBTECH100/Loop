import { ok, withAuth } from "@/lib/api";
import { enforce } from "@/lib/rate-limit";
import { CLUSTER } from "@/lib/rate-limit-rules";
import { runClustering } from "@/services/theme.service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const POST = withAuth("ai:run", async (ctx) => {
  await enforce(CLUSTER, ctx.userId);
  return ok(await runClustering(ctx));
});
