const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Spaces requests so a provider's requests-per-minute limit is respected instead of bouncing off HTTP 429.
 * Free tiers allow only a handful per minute (Gemini's Flash-Lite: about 10-15). Callers are served in order, 60/rpm
 * seconds apart. Per process only: separate serverless instances do not share it, so it reduces 429s rather than
 * preventing every one, and the 429 handling in classification.service still applies. `rpm <= 0` means unlimited.
 */
export class Throttle {
  private nextAt = 0;
  constructor(
    private readonly rpm: number,
    private readonly now: () => number = Date.now,
    private readonly sleep: (ms: number) => Promise<void> = realSleep,
  ) {}

  async wait(): Promise<void> {
    if (this.rpm <= 0) return;
    const t = this.now();
    const start = Math.max(t, this.nextAt); // reserve a slot synchronously so concurrent callers queue up correctly
    this.nextAt = start + 60_000 / this.rpm;
    if (start > t) await this.sleep(start - t);
  }
}
