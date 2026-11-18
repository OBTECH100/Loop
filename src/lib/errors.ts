/** Errors that map directly to an HTTP response. Anything else becomes a generic 500. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const unauthorized = (msg = "Sign in required.") => new ApiError(401, "UNAUTHORIZED", msg);
export const forbidden = (msg = "You do not have permission to do this.") => new ApiError(403, "FORBIDDEN", msg);
// Cross-workspace IDs deliberately look exactly like missing IDs, so IDs cannot be probed.
export const notFound = (what = "Resource") => new ApiError(404, "NOT_FOUND", `${what} not found.`);
export const conflict = (code: string, msg: string) => new ApiError(409, code, msg);
export const badRequest = (msg: string, details?: unknown) => new ApiError(400, "BAD_REQUEST", msg, details);

/** 429. `retryAfterSeconds` becomes the Retry-After header. */
export class RateLimitError extends ApiError {
  constructor(public readonly retryAfterSeconds: number) {
    const wait = retryAfterSeconds >= 120 ? `${Math.ceil(retryAfterSeconds / 60)} minutes` : `${retryAfterSeconds} seconds`;
    super(429, "RATE_LIMITED", `Too many requests. Please try again in about ${wait}.`);
    this.name = "RateLimitError";
  }
}
