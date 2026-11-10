import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import { findSimilarFeedback } from "@/lib/vector";

type Db = PrismaClient | Prisma.TransactionClient;

const MAX_THEMES_PER_FEEDBACK = 3;
const NEIGHBOURS = 5;
const MAX_NEIGHBOUR_THEMES = 2;

/** Case/punctuation-insensitive key so "Billing Issues", "billing issues." and "Billing  issues" are one theme. */
export const themeKey = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export interface ThemePlan {
  existingThemeIds: string[];
  newThemeNames: string[];
}

/**
 * Decides which themes a feedback item belongs to.
 *  1. Neighbours: among the most similar already-themed feedback (same workspace, same embedding model, above the
 *     similarity threshold), adopt the theme(s) that at least half of those neighbours share.
 *  2. Names: any model-suggested name that matches an existing theme (ignoring case) is linked.
 *  3. New themes are created only when step 1 found no cluster to join. This keeps the theme list from sprawling.
 * `suggested` may be empty (used by clustering, which never creates themes).
 */
export async function planThemes(
  db: Db,
  a: { workspaceId: string; feedbackId: string; vector: number[]; model: string; themeSimilarity: number; suggested: string[] },
): Promise<ThemePlan> {
  const hits = (
    await findSimilarFeedback(db, {
      workspaceId: a.workspaceId,
      vector: a.vector,
      model: a.model,
      limit: NEIGHBOURS,
      excludeFeedbackId: a.feedbackId,
      onlyThemed: true,
    })
  ).filter((h) => h.similarity >= a.themeSimilarity);

  const fromNeighbours: string[] = [];
  if (hits.length) {
    const links = await db.feedbackTheme.findMany({
      where: { workspaceId: a.workspaceId, feedbackId: { in: hits.map((h) => h.id) } },
      select: { feedbackId: true, themeId: true },
    });
    const support = new Map<string, number>();
    for (const l of links) support.set(l.themeId, (support.get(l.themeId) ?? 0) + 1);
    [...support.entries()]
      .filter(([, n]) => n / hits.length >= 0.5)
      .sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))
      .slice(0, MAX_NEIGHBOUR_THEMES)
      .forEach(([id]) => fromNeighbours.push(id));
  }

  const workspaceThemes = await db.theme.findMany({ where: { workspaceId: a.workspaceId }, select: { id: true, name: true } });
  const byKey = new Map(workspaceThemes.map((t) => [themeKey(t.name), t.id]));
  const ids = new Set(fromNeighbours);
  const newNames: string[] = [];
  const seenNew = new Set<string>();
  for (const raw of a.suggested) {
    const name = raw.replace(/\s+/g, " ").trim();
    const key = themeKey(name);
    if (!key) continue;
    const existing = byKey.get(key);
    if (existing) ids.add(existing);
    else if (!seenNew.has(key)) {
      seenNew.add(key);
      newNames.push(name);
    }
  }
  const existingThemeIds = [...ids].slice(0, MAX_THEMES_PER_FEEDBACK);
  const newThemeNames = fromNeighbours.length ? [] : newNames.slice(0, MAX_THEMES_PER_FEEDBACK - existingThemeIds.length);
  return { existingThemeIds, newThemeNames };
}

/**
 * Creates any missing themes and returns their ids. Race-safe: `ON CONFLICT DO NOTHING` means two workers creating
 * the same theme at once both succeed (no unique-violation, which would also abort a surrounding transaction).
 * Names are processed in a fixed order so concurrent workers cannot deadlock on each other's inserts.
 * Run this BEFORE the classification transaction; a leftover empty theme is harmless and removed by clustering.
 */
export async function ensureThemes(db: Db, workspaceId: string, names: string[]): Promise<string[]> {
  const ordered = [...names].sort((x, y) => themeKey(x).localeCompare(themeKey(y)));
  const ids: string[] = [];
  for (const name of ordered) {
    await db.$executeRaw`
      INSERT INTO "Theme" (id, "workspaceId", name, "updatedAt") VALUES (${randomUUID()}, ${workspaceId}, ${name}, now())
      ON CONFLICT ("workspaceId", name) DO NOTHING`;
    const t = await db.theme.findUniqueOrThrow({ where: { workspaceId_name: { workspaceId, name } }, select: { id: true } });
    ids.push(t.id);
  }
  return ids;
}

/** Replaces a feedback item's theme links. Run inside the same transaction as the classification write. */
export async function replaceThemeLinks(tx: Prisma.TransactionClient, a: { workspaceId: string; feedbackId: string }, themeIds: string[]) {
  await tx.feedbackTheme.deleteMany({ where: { feedbackId: a.feedbackId, workspaceId: a.workspaceId } });
  const unique = [...new Set(themeIds)].slice(0, MAX_THEMES_PER_FEEDBACK);
  if (unique.length) {
    // The composite FKs (feedbackId, workspaceId) and (themeId, workspaceId) reject any cross-workspace link.
    await tx.feedbackTheme.createMany({
      data: unique.map((themeId) => ({ workspaceId: a.workspaceId, feedbackId: a.feedbackId, themeId })),
      skipDuplicates: true,
    });
  }
  return unique.length;
}
