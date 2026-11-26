import { AIProviderError } from "@/lib/ai/errors";

export interface RetryOptions {
  attempts?: number;
  baseMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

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
      // wait at least as long as the provider asked (capped), otherwise back off exponentially
      const asked = err instanceof AIProviderError ? (err.retryAfterMs ?? 0) : 0;
      await sleep(Math.min(15_000, Math.max(baseMs * 2 ** i, asked)));
    }
  }
  throw lastError;
}
