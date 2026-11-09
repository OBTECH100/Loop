import { describe, expect, it } from "vitest";
import { registerSchema, loginSchema } from "@/lib/validations/auth";
import { createFeedbackSchema, listFeedbackQuerySchema } from "@/lib/validations/feedback";
import { slugify } from "@/lib/utils";
import { feedbackHash } from "@/lib/server-utils";

const validReg = { name: "Ada Lovelace", email: "Ada@Example.com ", password: "correct-horse-9", workspaceName: "Acme" };

describe("auth validation", () => {
  it("normalises email and accepts a valid registration", () => {
    expect(registerSchema.parse(validReg).email).toBe("ada@example.com");
  });
  it.each([
    ["short1", "too short"],
    ["lettersonlylong", "no digit"],
    ["1234567890123", "no letter"],
    ["a1".repeat(40), "over 72 chars"],
  ])("rejects weak password %s (%s)", (password) => expect(registerSchema.safeParse({ ...validReg, password }).success).toBe(false));
  it("rejects bad email on login", () => expect(loginSchema.safeParse({ email: "nope", password: "x" }).success).toBe(false));
});

describe("feedback validation", () => {
  const base = { content: "The export button does nothing.", channel: "SUPPORT_TICKET" };
  it("accepts valid input and treats blank customer label as missing", () => {
    expect(createFeedbackSchema.parse({ ...base, customerLabel: "" }).customerLabel).toBeUndefined();
  });
  it("rejects unknown channel, tiny content and future dates", () => {
    expect(createFeedbackSchema.safeParse({ ...base, channel: "FAX" }).success).toBe(false);
    expect(createFeedbackSchema.safeParse({ ...base, content: "hi" }).success).toBe(false);
    expect(createFeedbackSchema.safeParse({ ...base, submittedAt: "2999-01-01" }).success).toBe(false);
  });
  it("caps pageSize and defaults pagination", () => {
    expect(listFeedbackQuerySchema.parse({})).toMatchObject({ page: 1, pageSize: 20 });
    expect(listFeedbackQuerySchema.safeParse({ pageSize: "1000" }).success).toBe(false);
  });
});

describe("utils", () => {
  it("feedbackHash ignores case/whitespace but separates workspaces' content by channel and day", () => {
    const d = new Date("2026-03-01T10:00:00Z");
    expect(feedbackHash("Slow  app", "NPS_SURVEY", "A", d)).toBe(feedbackHash("slow app", "NPS_SURVEY", "a", d));
    expect(feedbackHash("slow app", "NPS_SURVEY", "a", d)).not.toBe(feedbackHash("slow app", "SUPPORT_TICKET", "a", d));
    expect(feedbackHash("slow app", "NPS_SURVEY", "a", d)).not.toBe(
      feedbackHash("slow app", "NPS_SURVEY", "a", new Date("2026-03-02T10:00:00Z")),
    );
  });
  it("slugify strips unsafe characters", () => expect(slugify("  Acme & Sons, Inc.! ")).toBe("acme-sons-inc"));
});
