import { ok, parseJson, withAuth } from "@/lib/api";
import { enforce } from "@/lib/rate-limit";
import { ASK } from "@/lib/rate-limit-rules";
import { askSchema } from "@/lib/validations/ai";
import { askLoop } from "@/services/ask.service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const POST = withAuth("ai:ask", async (ctx, req) => {
  await enforce(ASK, ctx.userId);
  const { question } = await parseJson(req, askSchema);
  return ok(await askLoop(ctx, question));
});
