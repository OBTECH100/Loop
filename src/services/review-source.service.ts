import { Channel, Prisma, ReviewStore, type ReviewSource } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError, badRequest, conflict, notFound } from "@/lib/errors";
import { feedbackHash } from "@/lib/server-utils";
import type { AuthContext } from "@/lib/session";
import type { AddReviewSourceInput } from "@/lib/validations/review-sources";
import {
  APP_LABEL_CHARS,
  MAX_REVIEW_PAGES,
  parseReviewsPage,
  parseSearchResults,
  reviewContent,
  reviewLabel,
  reviewsUrl,
  searchUrl,
  sentimentFromRating,
} from "@/lib/app-store";

const MAX_SOURCES_PER_WORKSPACE = 10;
const MANUAL_SYNC_COOLDOWN_MS = 60_000;
const CRON_MIN_AGE_MS = 10 * 60_000;
const REGULAR_SYNC_PAGES = 3; // the 150 newest reviews are plenty for a periodic check
const sourceSelect = {
  id: true,
  store: true,
  externalId: true,
  name: true,
  developer: true,
  iconUrl: true,
  country: true,
  lastSyncedAt: true,
  lastSyncNew: true,
  lastError: true,
  createdAt: true,
} satisfies Prisma.ReviewSourceSelect;

async function getJson(url: string): Promise<{ status: number; json: unknown }> {
  let res: Response;
  try {
    res = await fetch(url, { headers: { accept: "application/json", "user-agent": "LOOP/1.0" }, signal: AbortSignal.timeout(10_000), cache: "no-store" });
  } catch {
    throw new ApiError(502, "APP_STORE_UNREACHABLE", "Could not reach the App Store. Check the connection and try again.");
  }
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}

/** Find apps by name in Apple's public catalogue. */
export async function searchApps(term: string, country: string) {
  const { status, json } = await getJson(searchUrl(term, country));
  if (status >= 400) throw new ApiError(502, "APP_STORE_ERROR", "The App Store search is not available right now.");
  return parseSearchResults(json);
}

export async function listSources(ctx: AuthContext) {
  const sources = await prisma.reviewSource.findMany({ where: { workspaceId: ctx.workspaceId }, select: sourceSelect, orderBy: { createdAt: "desc" } });
  // Reviews end their label with the app name, so counting per app needs no extra column.
  // (Connecting the same app in two countries counts its reviews under both.)
  return Promise.all(
    sources.map(async (s) => ({
      ...s,
      reviewCount: await prisma.feedback.count({
        where: { workspaceId: ctx.workspaceId, channel: Channel.APP_STORE_REVIEW, customerLabel: { endsWith: ` · ${s.name.slice(0, APP_LABEL_CHARS)}` } },
      }),
    })),
  );
}

/** Pulls the newest reviews and stores the ones we do not have yet. Safe to run again and again. */
async function runSync(source: Pick<ReviewSource, "id" | "workspaceId" | "externalId" | "name" | "country">, maxPages: number) {
  try {
    const reviews = [];
    for (let page = 1; page <= maxPages; page++) {
      const { status, json } = await getJson(reviewsUrl(source.externalId, source.country, page));
      if (status >= 400) {
        if (page === 1) throw new ApiError(502, "APP_STORE_ERROR", "The App Store did not return reviews for this app and country.");
        break; // ran past the last page
      }
      const batch = parseReviewsPage(json);
      if (batch.length === 0) break;
      reviews.push(...batch);
    }

    const rows = reviews
      .map((r) => ({ r, content: reviewContent(r) }))
      .filter(({ content }) => content.length >= 3)
      .map(({ r, content }) => {
        const customerLabel = reviewLabel(r.author, r.rating, source.name);
        const sentiment = sentimentFromRating(r.rating);
        return {
          workspaceId: source.workspaceId,
          content: content.slice(0, 5000),
          channel: Channel.APP_STORE_REVIEW,
          customerLabel,
          submittedAt: r.submittedAt,
          contentHash: feedbackHash(content, Channel.APP_STORE_REVIEW, customerLabel, r.submittedAt),
          sentiment,
          explanation: `Provisional: based on the ${r.rating}-star App Store rating.`,
        };
      });

    // The unique (workspaceId, contentHash) key makes repeat syncs skip reviews that are already stored.
    const res = rows.length ? await prisma.feedback.createMany({ data: rows, skipDuplicates: true }) : { count: 0 };
    await prisma.reviewSource.update({ where: { id: source.id }, data: { lastSyncedAt: new Date(), lastSyncNew: res.count, lastError: null } });
    return { fetched: rows.length, added: res.count };
  } catch (err) {
    const message = err instanceof ApiError ? err.message : "Sync failed. Try again later.";
    await prisma.reviewSource.update({ where: { id: source.id }, data: { lastError: message } }).catch(() => undefined);
    throw err;
  }
}

export async function addSource(ctx: AuthContext, input: AddReviewSourceInput) {
  const existing = await prisma.reviewSource.count({ where: { workspaceId: ctx.workspaceId } });
  if (existing >= MAX_SOURCES_PER_WORKSPACE) throw badRequest(`You can connect up to ${MAX_SOURCES_PER_WORKSPACE} apps.`);
  let source: ReviewSource;
  try {
    source = await prisma.reviewSource.create({
      data: {
        workspaceId: ctx.workspaceId,
        store: ReviewStore.APP_STORE,
        externalId: input.externalId,
        name: input.name,
        developer: input.developer,
        iconUrl: input.iconUrl,
        country: input.country,
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw conflict("SOURCE_EXISTS", "This app is already connected for that country.");
    }
    throw err;
  }
  // First import pulls the whole feed. If it fails the app stays connected and shows the error.
  const result = await runSync(source, MAX_REVIEW_PAGES).catch(() => ({ fetched: 0, added: 0 }));
  return { id: source.id, ...result };
}

export async function syncSource(ctx: AuthContext, id: string) {
  const source = await prisma.reviewSource.findFirst({ where: { id, workspaceId: ctx.workspaceId } });
  if (!source) throw notFound("App");
  if (source.lastSyncedAt && Date.now() - source.lastSyncedAt.getTime() < MANUAL_SYNC_COOLDOWN_MS) {
    throw conflict("SYNC_TOO_SOON", "This app was just checked. Try again in a minute.");
  }
  return runSync(source, REGULAR_SYNC_PAGES);
}

export async function removeSource(ctx: AuthContext, id: string) {
  const { count } = await prisma.reviewSource.deleteMany({ where: { id, workspaceId: ctx.workspaceId } });
  if (count === 0) throw notFound("App");
}

/** For the scheduled job: checks every connected app that has not been checked recently. */
export async function syncAllSources() {
  const cutoff = new Date(Date.now() - CRON_MIN_AGE_MS);
  const due = await prisma.reviewSource.findMany({
    where: { OR: [{ lastSyncedAt: null }, { lastSyncedAt: { lt: cutoff } }] },
    take: 50,
    orderBy: { lastSyncedAt: { sort: "asc", nulls: "first" } },
  });
  let added = 0;
  let failed = 0;
  for (const s of due) {
    try {
      added += (await runSync(s, REGULAR_SYNC_PAGES)).added;
    } catch {
      failed++;
    }
  }
  return { checked: due.length, added, failed };
}
