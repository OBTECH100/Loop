/** Provider is missing or misconfigured. Surfaces as HTTP 503 and never consumes a classification attempt. */
export class AIConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AIConfigError";
  }
}

/** The provider call failed. `retryable` is true for timeouts, rate limits and 5xx responses. */
export class AIProviderError extends Error {
  constructor(
    message: string,
    public readonly retryable = false,
    public readonly status?: number,
    /** How long the provider asked us to wait (Retry-After / retry-after-ms), if it said. */
    public readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = "AIProviderError";
  }
}

/** The provider answered, but not in the shape we require. Nothing from such a response is ever saved. */
export class AIOutputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AIOutputError";
  }
}
