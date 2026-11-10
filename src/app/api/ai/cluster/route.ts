import { ok, withAuth } from "@/lib/api";
import { runClustering } from "@/services/theme.service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const POST = withAuth("ai:run", async (ctx) => ok(await runClustering(ctx)));
