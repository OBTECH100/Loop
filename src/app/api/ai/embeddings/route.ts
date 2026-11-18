import { ok, parseOptionalJson, withAuth } from "@/lib/api";
import { enforce } from "@/lib/rate-limit";
import { EMBEDDINGS } from "@/lib/rate-limit-rules";
import { embeddingsSchema } from "@/lib/validations/ai";
import { backfillEmbeddings } from "@/services/embedding.service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const POST = withAuth("ai:run", async (ctx, req) => {
  await enforce(EMBEDDINGS, ctx.userId);
  const { limit } = await parseOptionalJson(req, embeddingsSchema);
  return ok(await backfillEmbeddings(ctx, limit));
});
