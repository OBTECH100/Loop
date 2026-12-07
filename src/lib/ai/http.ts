import { AIOutputError, AIProviderError } from "@/lib/ai/errors";

export type FetchLike = typeof fetch;

/** Removes anything that looks like (or is) an API key before text is stored, logged or shown. */
export function redact(text: string, secrets: string[] = []): string {
  let out = text;
  for (const s of secrets) if (s.length >= 6) out = out.split(s).join("[redacted]");
  return out.replace(/\b(?:sk|AIza)[A-Za-z0-9_\-*.]{6,}/g, "[redacted]");
}

/** The provider's own explanation, when it sent one (OpenAI/Gemini: { error: { message } }), cleaned and shortened. */
function errorDetail(body: unknown, secrets: string[]): string | undefined {
  const first = Array.isArray(body) ? body[0] : body; // Google's compatibility layer sometimes wraps the error in an array
  const err = (first as { error?: unknown } | null)?.error;
  const raw =
    typeof err === "string"
      ? err
      : typeof (err as { message?: unknown } | null)?.message === "string"
        ? (err as { message: string }).message
        : undefined;
  if (!raw) return undefined;
  return redact(raw, secrets).replace(/\s+/g, " ").trim().slice(0, 240) || undefined;
}

/** Retry-After (seconds) or retry-after-ms, as milliseconds. */
function retryAfterMs(headers: Headers): number | undefined {
  const ms = Number(headers.get("retry-after-ms"));
  if (Number.isFinite(ms) && ms > 0) return ms;
  const s = Number(headers.get("retry-after"));
  return Number.isFinite(s) && s > 0 ? s * 1000 : undefined;
}

/**
 * Sends a request and returns parsed JSON. Request headers (which hold API keys) never appear in errors, and the
 * provider's own error text is included only after any key-like text has been redacted, so a 400 says WHY.
 */
async function requestJson(
  fetchImpl: FetchLike,
  method: "GET" | "POST",
  url: string,
  headers: Record<string, string>,
  body: unknown,
  timeoutMs: number,
  secrets: string[],
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetchImpl(url, {
      method,
      headers: { ...(method === "POST" ? { "content-type": "application/json" } : {}), ...headers },
      ...(method === "POST" ? { body: JSON.stringify(body) } : {}),
      signal: controller.signal,
    });
  } catch (err) {
    const timedOut = err instanceof Error && err.name === "AbortError";
    throw new AIProviderError(timedOut ? "The AI provider timed out." : "Could not reach the AI provider.", true);
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    const retryable = res.status === 408 || res.status === 409 || res.status === 429 || res.status >= 500;
    const detail = errorDetail(await res.json().catch(() => null), secrets);
    const hint = res.status === 401 || res.status === 403 ? " Check the API key." : "";
    throw new AIProviderError(
      `The AI provider returned HTTP ${res.status}${detail ? `: ${detail}` : "."}${hint}`,
      retryable,
      res.status,
      retryAfterMs(res.headers),
    );
  }
  try {
    return await res.json();
  } catch {
    throw new AIOutputError("The AI provider returned a body that is not JSON.");
  }
}

export const postJson = (
  fetchImpl: FetchLike,
  url: string,
  headers: Record<string, string>,
  body: unknown,
  timeoutMs = 30_000,
  secrets: string[] = [],
) => requestJson(fetchImpl, "POST", url, headers, body, timeoutMs, secrets);

export const getJson = (fetchImpl: FetchLike, url: string, headers: Record<string, string>, timeoutMs = 30_000, secrets: string[] = []) =>
  requestJson(fetchImpl, "GET", url, headers, undefined, timeoutMs, secrets);

/** Models sometimes wrap JSON in prose or code fences; take the outermost object. */
export function extractJsonObject(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1));
      } catch {
        /* fall through */
      }
    }
    throw new AIOutputError("The model did not return valid JSON.");
  }
}
