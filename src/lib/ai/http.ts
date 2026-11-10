import { AIOutputError, AIProviderError } from "@/lib/ai/errors";

export type FetchLike = typeof fetch;

/** POSTs JSON and returns parsed JSON. Error messages never include request headers (which hold API keys). */
export async function postJson(
  fetchImpl: FetchLike,
  url: string,
  headers: Record<string, string>,
  body: unknown,
  timeoutMs = 30_000,
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetchImpl(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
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
    const hint = res.status === 401 || res.status === 403 ? " Check the API key." : "";
    throw new AIProviderError(`The AI provider returned HTTP ${res.status}.${hint}`, retryable, res.status);
  }
  try {
    return await res.json();
  } catch {
    throw new AIOutputError("The AI provider returned a body that is not JSON.");
  }
}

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
