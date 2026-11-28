import { AIProviderError } from "@/lib/ai/errors";

export interface RetryOptions {
  attempts?: number;
  baseMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

/** The longest we will pause inside a single request. */
const MAX_WAIT_MS = 15_000;

const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Retries only transient provider failures (timeouts, 429, 5xx) with exponential backoff. */
export async function withRetry<T>(fn: () => Promise<T>, { attempts = 3, baseMs = 400, sleep = realSleep }: RetryOptions = {}): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const retryable = err instanceof AIProviderError && err.retryable;
      if (!retryable || i === attempts - 1) throw err;
      // Wait at least as long as the provider asked. But if it wants longer than we are willing to wait inside one request
      // (for example "come back in an hour" when a daily quota is used up), fail fast and let the caller queue the work.
      const asked = err instanceof AIProviderError ? (err.retryAfterMs ?? 0) : 0;
      if (asked > MAX_WAIT_MS) throw err;
      await sleep(Math.min(MAX_WAIT_MS, Math.max(baseMs * 2 ** i, asked)));
    }
  }
  throw lastError;
}
