/**
 * A fake OpenAI / Gemini server for testing LOOP's AI integration over REAL HTTP, with no API key and no network.
 *
 *   npx tsx scripts/fake-openai.ts openai 4010      # or: gemini 4010
 *
 * It speaks the OpenAI chat-completions and embeddings wire format (Gemini exposes the same through its
 * OpenAI-compatible endpoint) and enforces constraints of the real APIs that are easy to get wrong:
 *   - OpenAI: JSON mode needs the word "JSON" in the messages; o-series/gpt-5 models reject `temperature`;
 *     text-embedding-ada-002 rejects `dimensions`; the -large embedding model returns 3072 dims unless asked otherwise.
 *   - Gemini: only gemini-* models; ONLY Flash-Lite models are allowed on the "free tier" (other models answer 429, as
 *     Google's free tier allows regular Flash only a few requests per day); errors arrive wrapped in an array;
 *     embeddings honour `dimensions` but are not normalised.
 * It is NOT the real service: it is my reading of the documented behaviour, so passing these tests shows LOOP follows
 * that reading, not that Google's or OpenAI's servers behave identically. `npm run ai:check` against a real key does that.
 *
 * Failure modes are chosen by a marker inside the API key: -429once -429always -500 -badjson -wrongshape -fabricate -promise -slow
 * The answers themselves come from LOOP's offline mock model, wrapped in the real response format.
 */
import http from "node:http";
import { hashEmbed, MockJsonLlm } from "../src/lib/ai/mock";

export type Flavor = "openai" | "gemini";
export interface Recorded {
  method: string;
  path: string;
  model?: string;
  body: Record<string, unknown>;
  keyMarker: string;
}

const llm = new MockJsonLlm();
/** Chat models this fake knows. Anything else is a 404, as with the real API. */
const GEMINI_CHAT_MODELS = new Set([
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.8-flash",
  "gemini-flash-latest",
  "gemini-flash-lite-latest",
]);

const mask = (key: string) => (key.length > 12 ? `${key.slice(0, 7)}***${key.slice(-4)}` : "***");
const approxTokens = (s: string) => Math.ceil(s.length / 4);

export async function startFakeServer(opts: { flavor: Flavor; port?: number } = { flavor: "openai" }) {
  const { flavor } = opts;
  const prefix = flavor === "gemini" ? "/v1beta/openai" : "/v1";
  const requests: Recorded[] = [];
  const seen429 = new Set<string>();

  const send = (res: http.ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) => {
    res.writeHead(status, { "content-type": "application/json", ...headers });
    res.end(JSON.stringify(body));
  };
  // Gemini's compatibility layer sometimes wraps errors in an array; OpenAI does not.
  const fail = (res: http.ServerResponse, status: number, message: string, headers: Record<string, string> = {}, code?: string) => {
    const err = { error: { message, type: "invalid_request_error", ...(code ? { code } : {}) } };
    send(res, status, flavor === "gemini" ? [err] : err, headers);
  };

  const server = http.createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const raw = Buffer.concat(chunks).toString("utf8");
    const url = new URL(req.url ?? "/", "http://x");
    const key = String(req.headers.authorization ?? "").replace(/^Bearer /, "");
    let body: Record<string, unknown> = {};
    try {
      body = raw ? JSON.parse(raw) : {};
    } catch {
      return fail(res, 400, "We could not parse the JSON body of your request.");
    }
    const marker = (/-(429once|429always|500|badjson|wrongshape|fabricate|promise|slow)/.exec(key) ?? [])[1] ?? "";
    requests.push({
      method: req.method ?? "",
      path: url.pathname,
      model: typeof body.model === "string" ? body.model : undefined,
      body,
      keyMarker: marker,
    });

    if (!url.pathname.startsWith(prefix)) return fail(res, 404, "Not found");
    const route = url.pathname.slice(prefix.length);

    // authentication
    const validKey = flavor === "gemini" ? key.startsWith("AIza") : key.startsWith("sk-");
    if (!validKey) {
      return flavor === "gemini"
        ? fail(res, 400, "API key not valid. Please pass a valid API key.")
        : fail(
            res,
            401,
            `Incorrect API key provided: ${mask(key)}. You can find your API key at https://platform.openai.com/account/api-keys.`,
            {},
            "invalid_api_key",
          );
    }
    if (marker === "500") return fail(res, 500, "The server had an error while processing your request.");
    if (marker === "429always" || (marker === "429once" && !seen429.has(key))) {
      seen429.add(key);
      return fail(res, 429, "Rate limit reached for requests. Please try again later.", { "retry-after-ms": "30" });
    }
    if (marker === "slow") await new Promise((r) => setTimeout(r, 2500));

    if (route === "/models" && req.method === "GET") {
      const ids =
        flavor === "gemini"
          ? ["models/gemini-3.5-flash-lite", "models/gemini-3.6-flash", "models/gemini-embedding-001"]
          : ["gpt-4o-mini", "gpt-5-mini", "text-embedding-3-small", "text-embedding-3-large"];
      return send(res, 200, { object: "list", data: ids.map((id) => ({ id, object: "model" })) });
    }

    if (route === "/embeddings" && req.method === "POST") {
      const model = body.model;
      if (typeof model !== "string") return fail(res, 400, "you must provide a model parameter");
      const input = Array.isArray(body.input) ? (body.input as string[]) : typeof body.input === "string" ? [body.input] : null;
      if (!input || input.length === 0 || input.some((t) => typeof t !== "string")) return fail(res, 400, "'input' is a required property");
      let dims: number;
      if (flavor === "gemini") {
        if (model !== "gemini-embedding-001")
          return fail(res, 404, `models/${model} is not found for API version v1beta, or is not supported for embedContent.`);
        dims = typeof body.dimensions === "number" ? body.dimensions : 3072;
      } else {
        const known: Record<string, number> = {
          "text-embedding-3-small": 1536,
          "text-embedding-3-large": 3072,
          "text-embedding-ada-002": 1536,
        };
        if (!(model in known))
          return fail(res, 404, `The model \`${model}\` does not exist or you do not have access to it.`, {}, "model_not_found");
        if (body.dimensions !== undefined && !model.startsWith("text-embedding-3"))
          return fail(res, 400, "This model does not support specifying dimensions.");
        dims = typeof body.dimensions === "number" ? body.dimensions : known[model];
      }
      const data = input.map((text, index) => {
        const base = [...hashEmbed(text), ...hashEmbed(`${text}#2`)]; // 3072 values
        const v = base.slice(0, dims);
        return { object: "embedding", index, embedding: flavor === "gemini" && dims !== 3072 ? v.map((x) => x * 3) : v }; // Gemini: not normalised below full size
      });
      return send(res, 200, {
        object: "list",
        data,
        model,
        usage: {
          prompt_tokens: input.reduce((n, t) => n + approxTokens(t), 0),
          total_tokens: input.reduce((n, t) => n + approxTokens(t), 0),
        },
      });
    }

    if (route === "/chat/completions" && req.method === "POST") {
      const model = body.model;
      if (typeof model !== "string") return fail(res, 400, "you must provide a model parameter");
      const messages = body.messages as { role: string; content: string }[] | undefined;
      if (!Array.isArray(messages) || messages.length === 0) return fail(res, 400, "[] is too short - 'messages'");
      const rf = body.response_format as { type?: string } | undefined;
      if (rf?.type === "json_object" && !messages.some((m) => /json/i.test(m.content))) {
        return fail(res, 400, "'messages' must contain the word 'json' in some form, to use 'response_format' of type 'json_object'.");
      }
      if (flavor === "openai" && /^(o\d|gpt-5)/.test(model) && "temperature" in body) {
        return fail(
          res,
          400,
          `Unsupported value: 'temperature' does not support ${String(body.temperature)} with this model. Only the default (1) value is supported.`,
          {},
          "unsupported_value",
        );
      }
      if (flavor === "gemini") {
        if (!GEMINI_CHAT_MODELS.has(model))
          return fail(res, 404, `models/${model} is not found for API version v1beta, or is not supported for generateContent.`);
        if (!model.includes("lite")) {
          return fail(
            res,
            429,
            `You exceeded your current quota, please check your plan and billing details. Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 20, model: ${model}`,
            { "retry-after": "3600" },
          );
        }
      }

      const system = messages.find((m) => m.role === "system")?.content ?? "";
      const user = messages
        .filter((m) => m.role === "user")
        .map((m) => m.content)
        .join("\n");
      let out: unknown;
      try {
        if (system.includes("You classify customer feedback")) {
          const [first, ...rest] = user.split("\n");
          const content = /<feedback>\n([\s\S]*?)\n<\/feedback>/.exec([first, ...rest].join("\n"))?.[1] ?? user;
          out = await llm.completeJson({
            task: "classify",
            system,
            user,
            input: { content, existingThemes: (JSON.parse(first) as { existingThemes?: string[] }).existingThemes ?? [] },
          });
        } else if (system.includes("You answer questions about customer feedback")) {
          out = await llm.completeJson({ task: "answer", system, user, input: JSON.parse(user) });
        } else if (system.includes("narrative of a Voice-of-Customer report")) {
          const parsed = JSON.parse(user) as { facts: { stats: unknown; period: unknown } };
          out = await llm.completeJson({ task: "report", system, user, input: { stats: parsed.facts.stats, period: parsed.facts.period } });
          if (marker === "fabricate")
            out = {
              ...(out as object),
              executiveSummary:
                'Feedback grew by 9999% and one customer wrote "the checkout destroyed our entire quarterly revenue plan" yesterday.',
            };
        } else if (system.includes("You draft a short reply from a company's product team")) {
          const [first] = user.split("\n");
          const content = /<feedback>\n([\s\S]*?)\n<\/feedback>/.exec(user)?.[1] ?? user;
          const meta = JSON.parse(first) as {
            tone: "friendly" | "formal";
            sentiment: "POSITIVE" | "NEUTRAL" | "NEGATIVE" | null;
            channel: string;
          };
          out = await llm.completeJson({ task: "reply", system, user, input: { content, ...meta } });
          if (marker === "promise")
            out = { reply: "Thanks for telling us. We will fix this by tomorrow and issue you a full refund, I promise." };
        } else if (system.includes("one-sentence descriptions of customer-feedback themes")) {
          out = await llm.completeJson({ task: "describe_theme", system, user, input: JSON.parse(user) });
        } else {
          out = { note: "unrecognised task" };
        }
      } catch {
        return fail(res, 400, "The fake server could not understand this prompt.");
      }
      if (marker === "wrongshape") out = { sentiment: "GREAT", sentimentScore: 7 };
      const content = marker === "badjson" ? "Sure! Here is the JSON you asked for, I hope it helps." : JSON.stringify(out);
      return send(res, 200, {
        id: "chatcmpl-fake",
        object: "chat.completion",
        model,
        choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }],
        usage: {
          prompt_tokens: approxTokens(system + user),
          completion_tokens: approxTokens(content),
          total_tokens: approxTokens(system + user + content),
        },
      });
    }
    return fail(res, 404, "Not found");
  });

  await new Promise<void>((resolve) => server.listen(opts.port ?? 0, "127.0.0.1", resolve));
  const port = (server.address() as { port: number }).port;
  return {
    url: `http://127.0.0.1:${port}${prefix}`,
    requests,
    close: () =>
      new Promise<void>((r) => {
        server.close(() => r());
        server.closeAllConnections?.();
      }),
  };
}

// CLI: npx tsx scripts/fake-openai.ts <openai|gemini> [port]
if (process.argv[1] && /fake-openai\.ts$/.test(process.argv[1])) {
  const flavor = (process.argv[2] === "gemini" ? "gemini" : "openai") as Flavor;
  startFakeServer({ flavor, port: Number(process.argv[3] ?? 4010) }).then((s) => console.log(`fake ${flavor} server listening: ${s.url}`));
}
