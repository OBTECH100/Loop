import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";

/**
 * The ONLY file that touches the pgvector column. Prisma cannot read or write `vector`, so this uses raw SQL,
 * and every statement is scoped by workspaceId. Keep it that way: raw SQL bypasses Prisma's guard rails.
 */
type Db = PrismaClient | Prisma.TransactionClient;

export const toVectorLiteral = (v: number[]) => `[${v.join(",")}]`;
export const parseVectorText = (s: string): number[] => JSON.parse(s) as number[];

export async function upsertEmbedding(db: Db, e: { workspaceId: string; feedbackId: string; vector: number[]; model: string }) {
  // The composite FK (feedbackId, workspaceId) makes Postgres reject a mismatched workspace.
  await db.$executeRaw`
    INSERT INTO "Embedding" (id, "workspaceId", "feedbackId", vector, model)
    VALUES (${randomUUID()}, ${e.workspaceId}, ${e.feedbackId}, ${toVectorLiteral(e.vector)}::vector, ${e.model})
    ON CONFLICT ("feedbackId") DO UPDATE SET vector = EXCLUDED.vector, model = EXCLUDED.model, "createdAt" = now()`;
}

/** One item's own stored vector and the model that made it (null if it has not been embedded). Always workspace-scoped. */
export async function getEmbedding(db: Db, workspaceId: string, feedbackId: string): Promise<{ vector: number[]; model: string } | null> {
  const rows = await db.$queryRaw<{ v: string; model: string }[]>`
    SELECT vector::text AS v, model FROM "Embedding" WHERE "workspaceId" = ${workspaceId} AND "feedbackId" = ${feedbackId} LIMIT 1`;
  return rows[0] ? { vector: parseVectorText(rows[0].v), model: rows[0].model } : null;
}

export interface SimilarHit {
  id: string;
  similarity: number;
}

/**
 * Nearest feedback by cosine similarity within ONE workspace and ONE embedding model.
 * The inner SELECT ... OFFSET 0 is a fence that stops Postgres using the global HNSW index: that index
 * filters by workspace AFTER its approximate search and can starve small tenants of results. Exact search over a
 * single workspace's rows is correct and fast at this scale.
 */
export async function findSimilarFeedback(
  db: Db,
  q: { workspaceId: string; vector: number[]; model: string; limit: number; excludeFeedbackId?: string; onlyThemed?: boolean },
): Promise<SimilarHit[]> {
  const lit = toVectorLiteral(q.vector);
  const exclude = q.excludeFeedbackId ? Prisma.sql`AND e."feedbackId" <> ${q.excludeFeedbackId}` : Prisma.empty;
  const themed = q.onlyThemed
    ? Prisma.sql`AND EXISTS (SELECT 1 FROM "FeedbackTheme" ft WHERE ft."feedbackId" = e."feedbackId" AND ft."workspaceId" = e."workspaceId")`
    : Prisma.empty;
  const rows = await db.$queryRaw<{ id: string; similarity: number }[]>`
    SELECT s."feedbackId" AS id, (1 - (s.vector <=> ${lit}::vector))::float8 AS similarity
    FROM (
      SELECT e."feedbackId", e.vector FROM "Embedding" e
      WHERE e."workspaceId" = ${q.workspaceId} AND e.model = ${q.model} ${exclude} ${themed}
      OFFSET 0
    ) s
    ORDER BY s.vector <=> ${lit}::vector
    LIMIT ${q.limit}`;
  return rows.map((r) => ({ id: r.id, similarity: Number(r.similarity) }));
}

export async function countEmbeddings(db: Db, workspaceId: string, model: string): Promise<number> {
  const rows = await db.$queryRaw<
    { n: number }[]
  >`SELECT count(*)::int AS n FROM "Embedding" WHERE "workspaceId" = ${workspaceId} AND model = ${model}`;
  return rows[0]?.n ?? 0;
}

/** Feedback with no embedding from `model` (either none at all, or only one from a different model). */
export async function listUnembedded(db: Db, workspaceId: string, model: string, limit: number) {
  return db.$queryRaw<{ id: string; content: string }[]>`
    SELECT f.id, f.content FROM "Feedback" f
    LEFT JOIN "Embedding" e ON e."feedbackId" = f.id AND e.model = ${model}
    WHERE f."workspaceId" = ${workspaceId} AND e.id IS NULL
    ORDER BY f."createdAt" ASC LIMIT ${limit}`;
}

export async function countUnembedded(db: Db, workspaceId: string, model: string): Promise<number> {
  const rows = await db.$queryRaw<{ n: number }[]>`
    SELECT count(*)::int AS n FROM "Feedback" f
    LEFT JOIN "Embedding" e ON e."feedbackId" = f.id AND e.model = ${model}
    WHERE f."workspaceId" = ${workspaceId} AND e.id IS NULL`;
  return rows[0]?.n ?? 0;
}

/** Classified feedback that has a current-model embedding but no theme yet, with its vector. */
export async function listUnthemedWithVectors(db: Db, workspaceId: string, model: string, limit: number) {
  const rows = await db.$queryRaw<{ id: string; vec: string }[]>`
    SELECT e."feedbackId" AS id, e.vector::text AS vec FROM "Embedding" e
    JOIN "Feedback" f ON f.id = e."feedbackId" AND f."workspaceId" = e."workspaceId"
    WHERE e."workspaceId" = ${workspaceId} AND e.model = ${model} AND f."classificationStatus" = 'CLASSIFIED'
      AND NOT EXISTS (SELECT 1 FROM "FeedbackTheme" ft WHERE ft."feedbackId" = f.id AND ft."workspaceId" = f."workspaceId")
    ORDER BY f."createdAt" ASC LIMIT ${limit}`;
  return rows.map((r) => ({ id: r.id, vector: parseVectorText(r.vec) }));
}
