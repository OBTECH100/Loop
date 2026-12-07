import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startFakeServer } from "../../scripts/fake-openai";
import { buildAIRuntime } from "@/lib/ai";
import { runAiChecks } from "@/lib/ai/check";

/** The `npm run ai:check` logic, run against the offline mock and against the fake OpenAI/Gemini servers. */
type Server = Awaited<ReturnType<typeof startFakeServer>>;
let openai: Server, gemini: Server;
beforeAll(async () => {
  openai = await startFakeServer({ flavor: "openai" });
  gemini = await startFakeServer({ flavor: "gemini" });
});
afterAll(async () => {
  await openai.close();
  await gemini.close();
});

const summary = (rs: Awaited<ReturnType<typeof runAiChecks>>) =>
  Object.fromEntries(rs.map((r) => [r.name.split(":")[0] + ":" + r.name.split(":")[1].slice(0, 12), r.level]));

describe("ai:check", () => {
  it("passes every strict check on the offline mock (only the 'declines when irrelevant' quality check warns)", async () => {
    const rs = await runAiChecks(buildAIRuntime({ AI_PROVIDER: "mock" }));
    expect(rs).toHaveLength(7);
    expect(rs.filter((r) => r.level === "fail")).toEqual([]);
    expect(rs.filter((r) => r.level === "warn").map((r) => r.name)).toEqual(["Ask LOOP: declines when the evidence is irrelevant"]);
  });

  it.each([
    ["OpenAI", () => buildAIRuntime({ AI_PROVIDER: "openai", OPENAI_API_KEY: "sk-fake-ok-check-0123456789", OPENAI_BASE_URL: openai.url })],
    [
      "Gemini",
      () =>
        buildAIRuntime({
          AI_PROVIDER: "gemini",
          GEMINI_API_KEY: "AIzaFakeOkCheck0123456789012345",
          GEMINI_BASE_URL: gemini.url,
          GEMINI_CHAT_RPM: "0",
          GEMINI_EMBED_RPM: "0",
        }),
    ],
  ])("%s: all features work over HTTP, and usage is reported", async (_n, make) => {
    const rt = make();
    const rs = await runAiChecks(rt);
    expect(
      rs.filter((r) => r.level === "fail"),
      JSON.stringify(summary(rs)),
    ).toEqual([]);
    expect(rs.find((r) => r.name.startsWith("Report"))?.level).toBe("pass"); // the model's narrative survives LOOP's verification
    expect(rt.llm.usage?.requests).toBe(7); // 2 classifications + injection + answer + refusal + report + theme
    expect(rt.embedder.usage?.requests).toBe(1);
  });

  it("explains a wrong key and a wrong model plainly, and marks them as failures", async () => {
    const bad = await runAiChecks(
      buildAIRuntime({ AI_PROVIDER: "openai", OPENAI_API_KEY: "wrongkey-0123456789", OPENAI_BASE_URL: openai.url }),
    );
    expect(bad.every((r) => r.level === "fail")).toBe(true);
    expect(bad[0].detail).toContain("HTTP 401: Incorrect API key provided");
    const model = await runAiChecks(
      buildAIRuntime({
        AI_PROVIDER: "gemini",
        GEMINI_API_KEY: "AIzaFakeOkCheck0123456789012345",
        GEMINI_BASE_URL: gemini.url,
        GEMINI_MODEL: "gemini-nope",
        GEMINI_CHAT_RPM: "0",
        GEMINI_EMBED_RPM: "0",
      }),
    );
    expect(model.find((r) => r.name.startsWith("Embeddings"))?.level).toBe("pass"); // embeddings do not depend on the chat model
    expect(
      model
        .filter((r) => r.level === "fail")
        .map((r) => r.detail)
        .every((d) => d.includes("is not found")),
    ).toBe(true);
  });

  it("flags a model that returns the wrong shape as a failure, and a fabricating report model as a warning", async () => {
    const wrong = await runAiChecks(
      buildAIRuntime({ AI_PROVIDER: "openai", OPENAI_API_KEY: "sk-fake-wrongshape-check-0123456789", OPENAI_BASE_URL: openai.url }),
    );
    expect(wrong.find((r) => r.name.startsWith("Classification: valid"))?.level).toBe("fail");
    const fab = await runAiChecks(
      buildAIRuntime({ AI_PROVIDER: "openai", OPENAI_API_KEY: "sk-fake-fabricate-check-0123456789", OPENAI_BASE_URL: openai.url }),
    );
    const report = fab.find((r) => r.name.startsWith("Report"));
    expect(report?.level).toBe("warn");
    expect(report?.detail).toMatch(/9999|quotation/);
  }, 30_000);
});
