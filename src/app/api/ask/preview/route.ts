import { ok, parseJson, withAuth } from "@/lib/api";
import { askSchema } from "@/lib/validations/reports";
import { askPreview } from "@/services/ask.service";

export const dynamic = "force-dynamic";

/** Preview mode: keyword retrieval over real feedback. No AI model is called. */
export const POST = withAuth("ai:ask", async (ctx, req) => ok(await askPreview(ctx, (await parseJson(req, askSchema)).question)));
