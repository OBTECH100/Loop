/**
 * Minimal text-generation client for Ask LOOP (plain fetch, no SDK, so nothing extra to install).
 *
 * AI_PROVIDER="gemini"    + GEMINI_API_KEY     (Google AI Studio, has a free tier)
 * AI_PROVIDER="anthropic" + ANTHROPIC_API_KEY
 * Anything else (the default "mock") leaves Ask LOOP in preview mode with no AI call.
 */
const TIMEOUT_MS = 25_000;

type Provider = "gemini" | "anthropic";

function activeProvider(): Provider | null {
  const p = process.env.AI_PROVIDER?.trim().toLowerCase();
  if (p === "gemini" && process.env.GEMINI_API_KEY?.trim()) return "gemini";
  if (p === "anthropic" && process.env.ANTHROPIC_API_KEY?.trim()) return "anthropic";
  return null;
}

export const aiEnabled = (): boolean => activeProvider() !== null;
export const aiProvider = (): Provider | null => activeProvider();

async function post(url: string, headers: Record<string, string>, body: unknown): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { method: "POST", signal: ctrl.signal, headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`AI provider returned ${res.status}`); // never log the response body or the key
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function viaGemini(system: string, user: string, maxTokens: number, json: boolean): Promise<string> {
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const out = (await post(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    { "x-goog-api-key": process.env.GEMINI_API_KEY!.trim() },
    {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      // Newer Gemini models spend part of this budget on internal thinking, so it is generous.
      generationConfig: { maxOutputTokens: Math.max(maxTokens, 1500), temperature: json ? 0.1 : 0.3, ...(json ? { responseMimeType: "application/json" } : {}) },
    },
  )) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  return (out.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("").trim();
}

async function viaAnthropic(system: string, user: string, maxTokens: number): Promise<string> {
  const json = (await post(
    "https://api.anthropic.com/v1/messages",
    { "x-api-key": process.env.ANTHROPIC_API_KEY!.trim(), "anthropic-version": "2023-06-01" },
    {
      model: process.env.ANTHROPIC_MODEL?.trim() || "claude-sonnet-5-5",
      max_tokens: maxTokens,
      system,
      messages: [{ role: "user", content: user }],
    },
  )) as { content?: { type: string; text?: string }[] };
  return (json.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("").trim();
}

export async function generateText(opts: { system: string; user: string; maxTokens?: number; json?: boolean }): Promise<string> {
  const provider = activeProvider();
  if (!provider) throw new Error("No AI provider is configured");
  const maxTokens = opts.maxTokens ?? 700;
  return provider === "gemini" ? viaGemini(opts.system, opts.user, maxTokens, Boolean(opts.json)) : viaAnthropic(opts.system, opts.user, maxTokens);
}
