/**
 * Live check of LOOP's AI integration:   npm run ai:check
 * Reads .env (AI_PROVIDER and the matching key), then exercises embeddings, classification, Ask LOOP, the report
 * narrative and theme descriptions with a few tiny requests. Exit code 1 if anything LOOP depends on is broken.
 */
import "dotenv/config";
import { buildAIRuntime, GEMINI_BASE_URL } from "../src/lib/ai";
import { AIConfigError } from "../src/lib/ai/errors";
import { runAiChecks, type CheckResult } from "../src/lib/ai/check";
import { listModels, OPENAI_BASE_URL } from "../src/lib/ai/openai";

const icon = { pass: "✔", warn: "⚠", fail: "✖" } as const;
const env = process.env;

async function main() {
  let runtime;
  try {
    runtime = buildAIRuntime(env);
  } catch (err) {
    console.error(
      `\n✖ ${err instanceof AIConfigError ? err.message : String(err)}\n  Check AI_PROVIDER and its key in .env (see .env.example).`,
    );
    process.exit(1);
  }
  console.log(
    `\nProvider: ${runtime.provider}${runtime.isLive ? "" : "  (offline mock: this only checks LOOP's own plumbing, not a real model)"}`,
  );
  console.log(
    `Chat model: ${runtime.llmModel}\nEmbedding model: ${runtime.embedder.model}${runtime.maxBatch < 25 ? `\nBatch size: ${runtime.maxBatch} items per request (rate-limited provider)` : ""}`,
  );
  if (runtime.dataNotice) console.log(`Note: ${runtime.dataNotice}`);

  // Help with the most common mistake: a wrong model name. Lists what the key can actually use.
  const listing =
    runtime.provider === "gemini"
      ? { apiKey: env.GEMINI_API_KEY, baseUrl: (env.GEMINI_BASE_URL || GEMINI_BASE_URL).replace(/\/+$/, "") }
      : runtime.provider === "openai"
        ? { apiKey: env.OPENAI_API_KEY, baseUrl: (env.OPENAI_BASE_URL || OPENAI_BASE_URL).replace(/\/+$/, "") }
        : null;
  if (listing?.apiKey) {
    try {
      const ids = await listModels({ apiKey: listing.apiKey, baseUrl: listing.baseUrl });
      const missing = [runtime.llmModel, runtime.embedder.model].filter((m) => !ids.includes(m));
      console.log(
        `Models available to this key: ${ids.length}${missing.length ? `\n⚠ Not in that list: ${missing.join(", ")}. Check the spelling.` : ""}`,
      );
      if (missing.length)
        console.log(
          `  Some you could use: ${
            ids
              .filter((m) => /lite|embedding|mini/i.test(m))
              .slice(0, 8)
              .join(", ") || ids.slice(0, 8).join(", ")
          }`,
        );
    } catch (err) {
      console.log(`⚠ Could not list models (${err instanceof Error ? err.message : err}). Continuing.`);
    }
  }

  console.log(
    runtime.maxBatch < 25
      ? "\nRunning checks (requests are spaced to stay inside a free tier's limits, so this takes a minute)...\n"
      : "\nRunning checks...\n",
  );
  const print = (r: CheckResult) => console.log(`${icon[r.level]} ${r.name}  (${(r.ms / 1000).toFixed(1)}s)\n    ${r.detail}`);
  const results = await runAiChecks(runtime, print);

  const count = (l: CheckResult["level"]) => results.filter((r) => r.level === l).length;
  const u = runtime.llm.usage,
    e = runtime.embedder.usage;
  console.log(`\n${count("pass")} passed, ${count("warn")} warnings, ${count("fail")} failed.`);
  if (u || e)
    console.log(
      `Usage: ${u?.requests ?? 0} chat requests (${u?.promptTokens ?? 0} prompt + ${u?.completionTokens ?? 0} completion tokens), ${e?.requests ?? 0} embedding requests (${e?.promptTokens ?? 0} tokens).`,
    );
  if (count("fail"))
    console.log(
      "\nFix the failures above, then run this again. Common causes: a wrong key, a wrong model name, or a free-tier quota that is used up.",
    );
  else if (count("warn"))
    console.log("\nEverything LOOP depends on works. Warnings are about answer quality and are worth reading, not blocking.");
  else console.log("\nAll good.");
  process.exit(count("fail") ? 1 : 0);
}
main();
