// Pure helpers for Apple's public App Store endpoints (no database, no secrets), so they are easy to test.
// Apple publishes recent customer reviews per storefront (country) through an RSS/JSON feed, and an app
// search API. Both are public and need no key. The feed only exposes the most recent ~500 reviews.

export const MAX_REVIEW_PAGES = 10; // 50 reviews per page

export interface AppSearchResult {
  externalId: string;
  name: string;
  developer: string | null;
  iconUrl: string | null;
  rating: number | null;
  ratingCount: number | null;
}

export interface ParsedReview {
  author: string;
  rating: number;
  title: string;
  body: string;
  submittedAt: Date;
  version: string | null;
}

export const searchUrl = (term: string, country: string) =>
  `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&country=${country}&entity=software&limit=8`;

export const reviewsUrl = (appId: string, country: string, page: number) =>
  `https://itunes.apple.com/${country}/rss/customerreviews/page=${page}/id=${appId}/sortby=mostrecent/json`;

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function parseSearchResults(json: unknown): AppSearchResult[] {
  const results = (json as { results?: unknown })?.results;
  if (!Array.isArray(results)) return [];
  const out: AppSearchResult[] = [];
  for (const r of results as Record<string, unknown>[]) {
    const id = r?.trackId;
    const name = str(r?.trackName);
    if (!name || (typeof id !== "number" && typeof id !== "string")) continue;
    out.push({
      externalId: String(id),
      name,
      developer: str(r.artistName),
      iconUrl: str(r.artworkUrl100) ?? str(r.artworkUrl60),
      rating: num(r.averageUserRating),
      ratingCount: num(r.userRatingCount),
    });
  }
  return out;
}

const label = (node: unknown): string | null => str((node as { label?: unknown } | undefined)?.label);

/** Reads one page of Apple's customer-review feed. Entries without a star rating (such as the app's own entry) are skipped. */
export function parseReviewsPage(json: unknown): ParsedReview[] {
  const raw = (json as { feed?: { entry?: unknown } })?.feed?.entry;
  const entries = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const out: ParsedReview[] = [];
  for (const e of entries as Record<string, unknown>[]) {
    const rating = Number(label(e?.["im:rating"]));
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) continue;
    const title = label(e.title) ?? "";
    const body = label(e.content) ?? "";
    if (!title && !body) continue;
    const when = new Date(label(e.updated) ?? "");
    out.push({
      author: label((e.author as { name?: unknown } | undefined)?.name) ?? "App Store user",
      rating,
      title,
      body,
      submittedAt: Number.isNaN(when.getTime()) || when.getTime() > Date.now() ? new Date() : when,
      version: label(e["im:version"]),
    });
  }
  return out;
}

/** What the inbox shows as the feedback text. */
export function reviewContent(r: Pick<ParsedReview, "title" | "body">): string {
  if (r.title && r.body && r.title.toLowerCase() !== r.body.toLowerCase()) return `${r.title}: ${r.body}`;
  return r.body || r.title;
}

/** Star rating to a provisional sentiment (an AI classifier can refine it later). */
export function sentimentFromRating(rating: number): "POSITIVE" | "NEUTRAL" | "NEGATIVE" {
  return rating >= 4 ? "POSITIVE" : rating === 3 ? "NEUTRAL" : "NEGATIVE";
}

/** The app name is cut to this many characters inside a review's label (and when counting an app's reviews). */
export const APP_LABEL_CHARS = 40;

/** e.g. "Ada O. · 4★ · MyApp", always inside the 120-character customer label limit. */
export const reviewLabel = (author: string, rating: number, appName: string): string =>
  `${author.slice(0, 50)} · ${rating}★ · ${appName.slice(0, APP_LABEL_CHARS)}`;

/** Countries offered in the UI (Apple storefront codes). */
export const STOREFRONTS: { code: string; name: string }[] = [
  { code: "us", name: "United States" },
  { code: "gb", name: "United Kingdom" },
  { code: "ng", name: "Nigeria" },
  { code: "gh", name: "Ghana" },
  { code: "ke", name: "Kenya" },
  { code: "za", name: "South Africa" },
  { code: "in", name: "India" },
  { code: "ca", name: "Canada" },
  { code: "au", name: "Australia" },
  { code: "de", name: "Germany" },
  { code: "fr", name: "France" },
  { code: "ae", name: "United Arab Emirates" },
  { code: "br", name: "Brazil" },
];
