import { ok, parseJson, withAuth } from "@/lib/api";
import { askSchema } from "@/lib/validations/ai";
import { askLoop } from "@/services/ask.service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const POST = withAuth("ai:ask", async (ctx, req) => {
  const { question } = await parseJson(req, askSchema);
  return ok(await askLoop(ctx, question));
});
