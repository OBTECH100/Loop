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

<<<<<<< HEAD
/** 429. `retryAfterSeconds` becomes the Retry-After header. */
export class RateLimitError extends ApiError {
  constructor(public readonly retryAfterSeconds: number) {
    const wait = retryAfterSeconds >= 120 ? `${Math.ceil(retryAfterSeconds / 60)} minutes` : `${retryAfterSeconds} seconds`;
    super(429, "RATE_LIMITED", `Too many requests. Please try again in about ${wait}.`);
    this.name = "RateLimitError";
  }
}
=======
/** "Too many attempts". Carries how long to wait so the response can set Retry-After and the message can say so. */
export class RateLimitError extends ApiError {
  constructor(public readonly retryAfterSec: number) {
    super(429, "RATE_LIMITED", `Too many attempts. Please try again in ${waitText(retryAfterSec)}.`);
    this.name = "RateLimitError";
  }
}

export function waitText(sec: number): string {
  if (sec < 90) return "a minute";
  const min = Math.ceil(sec / 60);
  return min < 60 ? `${min} minutes` : min < 90 ? "an hour" : `${Math.ceil(min / 60)} hours`;
}
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
