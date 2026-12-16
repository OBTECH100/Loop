import { ZodError } from "zod";
import { getAIRuntime } from "@/lib/ai";
import { AIOutputError } from "@/lib/ai/errors";
import { replyRequest } from "@/lib/ai/prompts";
import { withRetry } from "@/lib/ai/retry";
import { notFound } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { buildTemplateReply, checkReply, replySchema, type ReplyTone } from "@/lib/reply";
import type { AuthContext } from "@/lib/session";

/**
 * A DRAFT reply to the customer behind a feedback item. LOOP never sends it. The AI's text is shown only if it passes
 * `checkReply` (no promises, dates, refunds, links or invented facts); otherwise a careful standard reply is returned
 * with a note saying why. A provider outage or rate limit is NOT hidden behind the template: it propagates (HTTP 429/502).
 */
export async function draftReply(ctx: AuthContext, feedbackId: string, tone: ReplyTone) {
  const f = await prisma.feedback.findFirst({
    where: { id: feedbackId, workspaceId: ctx.workspaceId },
    select: { content: true, channel: true, sentiment: true },
  });
  if (!f) throw notFound("Feedback");
  const runtime = getAIRuntime();
  const provider = { name: runtime.provider, live: runtime.isLive };
  const template = (note: string) => ({
    reply: buildTemplateReply({ tone, sentiment: f.sentiment }),
    source: "template" as const,
    note,
    tone,
    provider,
  });
  try {
    const raw = await withRetry(() =>
      runtime.llm.completeJson(replyRequest({ content: f.content, channel: f.channel, tone, sentiment: f.sentiment })),
    );
    const { reply } = replySchema.parse(raw);
    const verdict = checkReply(reply);
    if (!verdict.ok) return template(`The AI draft was replaced by a standard reply because ${verdict.reason}.`);
    return { reply, source: "ai" as const, note: null, tone, provider };
  } catch (err) {
    if (err instanceof AIOutputError || err instanceof ZodError)
      return template("The AI did not return a usable draft, so this is a standard reply.");
    throw err;
  }
}
