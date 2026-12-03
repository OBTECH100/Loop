import { ok, parseJson, withAuth } from "@/lib/api";
import { askSchema } from "@/lib/validations/reports";
import { askLoop } from "@/services/ask.service";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Ask LOOP: real feedback retrieval, with an AI-written answer when an AI provider is configured. */
export const POST = withAuth("ai:ask", async (ctx, req) => ok(await askLoop(ctx, (await parseJson(req, askSchema)).question)));
