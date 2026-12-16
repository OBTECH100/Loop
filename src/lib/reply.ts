import { z } from "zod";

/**
 * Drafting a reply to a customer is the one place where AI text can end up in front of the customer, so it is fenced in:
 * the draft is never sent by LOOP, customer text is treated as data, and `checkReply` rejects drafts that make
 * commitments or invent facts. A rejected draft is replaced by `buildTemplateReply`, which is written to pass the same check.
 */
export type ReplyTone = "friendly" | "formal";
export type ReplySentiment = "POSITIVE" | "NEUTRAL" | "NEGATIVE" | null;

export const replySchema = z.object({ reply: z.string().trim().min(20).max(900) });

const PROMISES: [RegExp, string][] = [
  [
    /\b(?:we|i)(?:'ll| will| are going to| shall| can) (?:definitely |certainly |absolutely )?(?:fix|resolve|solve|ship|release|add|build|deliver|refund|credit|compensate|prioriti[sz]e|have it|get this)/i,
    "promises an action",
  ],
  [/\b(?:i|we) (?:promise|guarantee|assure|commit)\b/i, "makes a guarantee"],
  [
    /\b(?:refund(?:ed|s)?|credit(?:ed)?|discount(?:ed)?|compensat\w+|free of charge|waive[sd]?|voucher|coupon)\b/i,
    "mentions money or compensation",
  ],
  [
    /\b(?:by|before|on) (?:tomorrow|tonight|today|monday|tuesday|wednesday|thursday|friday|next week|next month|the end of|end of)\b/i,
    "gives a date",
  ],
  [/\bwithin (?:\d+|a|an|one|two|three|four|five|a few) ?(?:minutes?|hours?|days?|weeks?|months?|business days?)\b/i, "gives a timeframe"],
  // "already been fixed", "has been resolved", "is now live", "was fixed", "we've fixed it", "fixed in the latest version"
  [
    /\b(?:already|now|has|have|had|was|were|is|are)\s+(?:(?:already|now|just|since|been)\s+)*(?:fixed|resolved|solved|corrected|addressed|live|released|shipped)\b|\bwe(?:'ve| have)?\s+(?:already |just |now )?(?:fixed|resolved|solved|corrected|shipped|released)\b|\bfixed in\b/i,
    "claims something is already fixed",
  ],
  [/https?:\/\/|\bwww\.|[\w.+-]+@[\w-]+\.[\w.]+|\b\d{3}[-. ]\d{3}[-. ]\d{4}\b/i, "includes a link or contact detail"],
  [/\bas an ai\b|\blanguage model\b/i, "talks about being an AI"],
  [/```|^#{1,6}\s|\*\*|^\s*[-*]\s/m, "uses markdown"],
];

export const countWords = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/** ok=false means the draft must not be shown as an AI draft. `reason` is safe to show to the user. */
export function checkReply(text: string): { ok: true } | { ok: false; reason: string } {
  for (const [re, what] of PROMISES) if (re.test(text)) return { ok: false, reason: `the draft ${what}` };
  const words = countWords(text);
  if (words < 20) return { ok: false, reason: "the draft is too short" };
  if (words > 130) return { ok: false, reason: "the draft is too long" };
  return { ok: true };
}

/** A fixed, careful reply used when the AI draft is unavailable or fails the check. No promises, no invented facts. */
export function buildTemplateReply({ tone, sentiment }: { tone: ReplyTone; sentiment: ReplySentiment }): string {
  const friendly = tone === "friendly";
  if (sentiment === "NEGATIVE") {
    return friendly
      ? "Hi, thank you for taking the time to tell us about this, and I'm sorry for the trouble. I've shared your message with the team so they can look into it properly. To help us understand what happened, could you tell us a little more about when you ran into it? Thanks again for letting us know."
      : "Hello, thank you for your feedback, and we apologise for the difficulty you experienced. Your message has been passed to the relevant team for review. To help us understand the situation, could you share any additional detail about when it occurred? We appreciate you taking the time to contact us.";
  }
  if (sentiment === "POSITIVE") {
    return friendly
      ? "Hi, thank you so much for the kind words, it really made our day. I've passed your message on to the team, who will be glad to hear it. If there is anything we could do even better for you, we would love to hear that too."
      : "Hello, thank you for your positive feedback, which we greatly appreciate. Your message has been shared with the team, who will be pleased to read it. If there is anything we could improve for you, please do let us know.";
  }
  return friendly
    ? "Hi, thank you for sharing your feedback with us. I've passed it on to the team so they can take it into account. If there is anything more you would like to add, or anything we could do better, please tell us. We read everything we receive."
    : "Hello, thank you for sharing your feedback. It has been passed to the relevant team so that it can be taken into account. If there is anything further you would like to add, please let us know. We read every message we receive.";
}
