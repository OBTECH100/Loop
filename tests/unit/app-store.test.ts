import { describe, expect, it } from "vitest";
import { parseReviewsPage, parseSearchResults, reviewContent, reviewLabel, reviewsUrl, sentimentFromRating } from "@/lib/app-store";

const entry = (over: Record<string, unknown> = {}) => ({
  author: { name: { label: "Ada O." } },
  "im:rating": { label: "4" },
  "im:version": { label: "2.1.0" },
  title: { label: "Works well" },
  content: { label: "Fast and simple to use." },
  updated: { label: "2026-03-01T10:00:00-07:00" },
  ...over,
});

describe("App Store review feed", () => {
  it("reads reviews and skips entries without a star rating (the app's own entry)", () => {
    const json = { feed: { entry: [{ "im:name": { label: "MyApp" } }, entry(), entry({ "im:rating": { label: "1" }, title: { label: "Crashes" } })] } };
    const out = parseReviewsPage(json);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ author: "Ada O.", rating: 4, version: "2.1.0" });
  });

  it("copes with a single entry, an empty feed and garbage", () => {
    expect(parseReviewsPage({ feed: { entry: entry() } })).toHaveLength(1);
    expect(parseReviewsPage({ feed: {} })).toEqual([]);
    expect(parseReviewsPage(null)).toEqual([]);
    expect(parseReviewsPage({ feed: { entry: [entry({ "im:rating": { label: "9" } })] } })).toEqual([]);
  });

  it("never dates a review in the future", () => {
    const out = parseReviewsPage({ feed: { entry: [entry({ updated: { label: "2999-01-01T00:00:00Z" } })] } });
    expect(out[0].submittedAt.getTime()).toBeLessThanOrEqual(Date.now());
  });

  it("builds the feedback text, sentiment and label", () => {
    expect(reviewContent({ title: "Great", body: "Love it" })).toBe("Great: Love it");
    expect(reviewContent({ title: "Same", body: "same" })).toBe("same");
    expect(sentimentFromRating(5)).toBe("POSITIVE");
    expect(sentimentFromRating(3)).toBe("NEUTRAL");
    expect(sentimentFromRating(2)).toBe("NEGATIVE");
    expect(reviewLabel("Ada O.", 4, "MyApp")).toBe("Ada O. · 4★ · MyApp");
    expect(reviewLabel("x".repeat(200), 4, "y".repeat(200)).length).toBeLessThanOrEqual(120);
  });

  it("reads search results and builds feed urls from validated parts only", () => {
    const apps = parseSearchResults({ results: [{ trackId: 123456, trackName: "MyApp", artistName: "Acme", artworkUrl100: "https://x/i.png", averageUserRating: 4.5, userRatingCount: 10 }, { trackName: "No id" }] });
    expect(apps).toEqual([{ externalId: "123456", name: "MyApp", developer: "Acme", iconUrl: "https://x/i.png", rating: 4.5, ratingCount: 10 }]);
    expect(reviewsUrl("123456", "ng", 2)).toBe("https://itunes.apple.com/ng/rss/customerreviews/page=2/id=123456/sortby=mostrecent/json");
  });
});
