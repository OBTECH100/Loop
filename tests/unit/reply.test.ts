import { describe, expect, it } from "vitest";
import { buildTemplateReply, checkReply, countWords, replySchema, type ReplySentiment, type ReplyTone } from "@/lib/reply";

const GOOD =
  "Hi, thanks for letting us know that the PDF export keeps crashing on your iPad, and I'm sorry it got in your way. I've shared this with the team so they can look into it. Could you tell us which iPad model and app version you are using?";

describe("checkReply (what a draft must never contain)", () => {
  it("accepts a careful, ordinary reply", () => {
    expect(checkReply(GOOD)).toEqual({ ok: true });
  });

  it.each([
    [
      "We will fix this by tomorrow and let you know once it is done, thank you for your patience with us on this one.",
      "promises an action",
    ],
    [
      "Thanks for the report, I promise we will sort this out properly and make sure it never happens to you again at all.",
      "makes a guarantee",
    ],
    [
      "Sorry about the trouble with your invoice. We'll process a full refund for you right away and pass this to the team too.",
      "mentions money or compensation",
    ],
    [
      "Thank you for telling us. We offer a discount on your next order to say sorry, and we have passed your note to the team.",
      "mentions money or compensation",
    ],
    [
      "Thank you for the feedback, the team has it now. Someone will get back to you within 24 hours with some more details for you.",
      "gives a timeframe",
    ],
    [
      "Thanks for flagging this. The team will look at it by Friday and write back to you with what they found out for you.",
      "gives a date",
    ],
    [
      "Good news, this has already been fixed in the latest version so please update the app and try the export again, thank you.",
      "claims something is already fixed",
    ],
    [
      "Thanks for the note. You can read more at https://example.com/help or write to support@example.com for more information on it.",
      "includes a link or contact detail",
    ],
    [
      "Thanks for the note. Please call us on 555-123-4567 at any time and the team will be glad to talk it through with you today.",
      "includes a link or contact detail",
    ],
    [
      "As an AI language model I cannot promise anything, but I have noted your feedback and will share it with the product team soon.",
      "talks about being an AI",
    ],
    [
      "**Thank you** for your feedback. We have passed it to the team and they will take it into account when planning their work.",
      "uses markdown",
    ],
  ])("rejects: %s → %s", (text, why) => {
    const v = checkReply(text);
    expect(v.ok).toBe(false);
    expect(v.ok === false && v.reason).toBe(`the draft ${why}`);
  });

  it.each([
    "this has already been fixed in the latest version",
    "the problem was fixed last week",
    "that issue is now resolved for everyone",
    "we've fixed it and you can export again",
    "we have already shipped a correction for this",
    "the export bug has been addressed",
    "it is fixed in the new release",
    "the new feature is now live for all accounts",
  ])("rejects every common way of claiming something is already fixed: %s", (phrase) => {
    const text = `Hi, thank you for telling us about this and I'm sorry for the trouble you had. I wanted you to know that ${phrase}, so please give it another try and tell the team how it goes for you.`;
    const v = checkReply(text);
    expect(v.ok, phrase).toBe(false);
    expect(v.ok === false && v.reason, phrase).toBe("the draft claims something is already fixed");
  });

  it("does not reject honest wording that merely mentions the customer's own problem", () => {
    for (const ok of [
      "Sorry the export is not fixed for you yet, I've shared this with the team so they can look into it and I would like to understand more about what you saw when it happened. Could you tell us which device you were using?",
      GOOD,
    ]) {
      expect(checkReply(ok), ok).toEqual({ ok: true });
    }
  });

  it("rejects replies that are too short or too long", () => {
    expect(checkReply("Thanks for your feedback, noted.")).toEqual({ ok: false, reason: "the draft is too short" });
    expect(checkReply(Array(140).fill("thanks").join(" "))).toEqual({ ok: false, reason: "the draft is too long" });
  });

  it("does not trip over innocent words that merely contain a trigger (accredited, fixation, discounted prices are a rejected word though)", () => {
    expect(checkReply(GOOD.replace("iPad", "accredited iPad"))).toEqual({ ok: true });
  });
});

describe("buildTemplateReply (the fallback)", () => {
  const tones: ReplyTone[] = ["friendly", "formal"];
  const sentiments: ReplySentiment[] = ["NEGATIVE", "POSITIVE", "NEUTRAL", null];

  it.each(tones.flatMap((t) => sentiments.map((s) => [t, s] as const)))(
    "%s / %s passes the same safety check, has a sensible length, and satisfies the schema",
    (tone, sentiment) => {
      const text = buildTemplateReply({ tone, sentiment });
      expect(checkReply(text)).toEqual({ ok: true });
      expect(countWords(text)).toBeGreaterThanOrEqual(35);
      expect(countWords(text)).toBeLessThanOrEqual(90);
      expect(replySchema.safeParse({ reply: text }).success).toBe(true);
    },
  );

  it("apologises for negative feedback, thanks for positive, and differs by tone", () => {
    expect(buildTemplateReply({ tone: "friendly", sentiment: "NEGATIVE" })).toMatch(/sorry/i);
    expect(buildTemplateReply({ tone: "formal", sentiment: "NEGATIVE" })).toMatch(/apologise/i);
    expect(buildTemplateReply({ tone: "friendly", sentiment: "POSITIVE" })).toMatch(/kind words/i);
    expect(buildTemplateReply({ tone: "friendly", sentiment: "NEUTRAL" })).not.toMatch(/sorry|apolog/i);
    expect(buildTemplateReply({ tone: "friendly", sentiment: null })).not.toBe(buildTemplateReply({ tone: "formal", sentiment: null }));
  });

  it("is deterministic", () => {
    expect(buildTemplateReply({ tone: "formal", sentiment: "NEGATIVE" })).toBe(
      buildTemplateReply({ tone: "formal", sentiment: "NEGATIVE" }),
    );
  });
});
