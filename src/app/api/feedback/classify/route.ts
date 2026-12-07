import { ok, parseJson, withAuth } from "@/lib/api";
import { aiEnabled } from "@/lib/ai";
import { classifyRequestSchema } from "@/lib/validations/classify";
import { classifyBatch, countPendingClassification } from "@/services/classify.service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** How many items still need an AI label, and whether the server has an AI provider set up. */
export const GET = withAuth("feedback:read", async (ctx) => ok({ pending: await countPendingClassification(ctx), aiEnabled: aiEnabled() }));

/** Label the next batch of unclassified feedback (or the given items) with AI. */
export const POST = withAuth("feedback:classify", async (ctx, req) => ok(await classifyBatch(ctx, await parseJson(req, classifyRequestSchema))));
