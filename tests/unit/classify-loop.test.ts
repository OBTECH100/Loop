import { afterEach, describe, expect, it, vi } from "vitest";
import { classifyUntilDone, describeLoop, humanDuration, type BatchResult } from "@/lib/classify-loop";

const batch = (o: Partial<BatchResult> = {}): BatchResult => ({
  processed: 4,
  classified: 4,
  failed: 0,
  needsReview: 0,
  remaining: 0,
  rateLimited: false,
  retryAfterSeconds: null,
  stoppedEarly: null,
  ...o,
});
const ok = (data: unknown) => new Response(JSON.stringify({ data }), { status: 200, headers: { "content-type": "application/json" } });
const script = (...results: (BatchResult | Response)[]) => {
  const f = vi.fn(async () => {
    const r = results.shift();
    if (!r) throw new Error("unexpected extra request");
    return r instanceof Response ? r : ok(r);
  });
  vi.stubGlobal("fetch", f);
  return f;
};
afterEach(() => vi.unstubAllGlobals());

describe("humanDuration", () => {
  it.each([
    [1, "1 seconds"],
    [45, "45 seconds"],
    [89, "89 seconds"],
    [120, "2 minutes"],
    [3600, "60 minutes"],
    [7200, "2 hours"],
  ])("%i s → %s", (s, text) => expect(humanDuration(s)).toBe(text));
});

describe("describeLoop (what the user is told)", () => {
  const s = (o = {}) => ({ classified: 12, failed: 0, remaining: 0, rateLimited: false, retryAfterSeconds: null, ...o });
  it("reports progress, completion and leftovers", () => {
    expect(describeLoop(s({ remaining: 5 }), false)).toBe("Classified 12. 5 left in the queue…");
    expect(describeLoop(s(), true)).toBe("Classified 12.");
    expect(describeLoop(s({ remaining: 3, failed: 2 }), true)).toBe(
      "Classified 12; 2 failed and will be retried or flagged for review. 3 still waiting.",
    );
  });
  it("explains a provider rate limit in plain words, with how long to wait and a singular/plural item count", () => {
    const m = describeLoop(s({ rateLimited: true, remaining: 40, retryAfterSeconds: 3600 }), true);
    expect(m).toContain("rate limit was reached");
    expect(m).toContain("free tiers allow only a few requests per minute and per day");
    expect(m).toContain("40 items are still waiting");
    expect(m).toContain("Try again in about 60 minutes.");
    expect(describeLoop(s({ rateLimited: true, remaining: 1 }), true)).toContain("1 item is still waiting. Try again in a little while.");
    expect(describeLoop(s({ rateLimited: true, classified: 0, remaining: 4, retryAfterSeconds: 60 }), true)).toMatch(
      /^Nothing could be classified yet\. The AI provider's rate limit was reached/,
    );
  });
});

describe("classifyUntilDone", () => {
  it("works through rounds until the queue is empty, summing results and reporting progress", async () => {
    const f = script(
      batch({ classified: 4, remaining: 8 }),
      batch({ classified: 3, failed: 1, remaining: 4 }),
      batch({ classified: 4, needsReview: 1, processed: 5, remaining: 0 }),
    );
    const seen: number[] = [];
    const r = await classifyUntilDone({ remaining: 12, onProgress: (p) => seen.push(p.remaining) });
    expect(r).toMatchObject({ classified: 11, failed: 2, remaining: 0, rateLimited: false }); // 1 failed (round 2) + 1 needs review (round 3)
    expect(seen).toEqual([8, 4, 0]);
    expect(f).toHaveBeenCalledTimes(3);
    expect(JSON.parse(String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toEqual({ limit: 25 });
  });

  it("stops at the first provider rate limit and does not call again", async () => {
    const f = script(
      batch({ classified: 2, remaining: 9 }),
      batch({ classified: 0, processed: 1, remaining: 9, rateLimited: true, retryAfterSeconds: 60, stoppedEarly: "rate_limit" }),
    );
    const r = await classifyUntilDone({ remaining: 11 });
    expect(r).toMatchObject({ classified: 2, remaining: 9, rateLimited: true, retryAfterSeconds: 60 });
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("gives up when a round makes no progress (instead of looping forever) and respects maxRounds", async () => {
    const stalled = script(batch({ processed: 0, classified: 0, remaining: 5 }));
    expect((await classifyUntilDone({ remaining: 5 })).remaining).toBe(5);
    expect(stalled).toHaveBeenCalledTimes(1);
    const many = script(batch({ remaining: 20 }), batch({ remaining: 16 }), batch({ remaining: 12 }));
    expect((await classifyUntilDone({ remaining: 24, maxRounds: 2 })).remaining).toBe(16);
    expect(many).toHaveBeenCalledTimes(2);
  });

  it("does nothing when the queue is already empty, and surfaces API errors", async () => {
    const f = script();
    expect(await classifyUntilDone({ remaining: 0 })).toMatchObject({ classified: 0, remaining: 0 });
    expect(f).not.toHaveBeenCalled();
    script(
      new Response(JSON.stringify({ error: { code: "AI_NOT_CONFIGURED", message: "AI_PROVIDER=gemini requires GEMINI_API_KEY." } }), {
        status: 503,
      }),
    );
    await expect(classifyUntilDone({ remaining: 3 })).rejects.toThrow(/requires GEMINI_API_KEY/);
  });
});
