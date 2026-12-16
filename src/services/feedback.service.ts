import { ClassificationStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { conflict, notFound } from "@/lib/errors";
import { feedbackHash } from "@/lib/server-utils";
import { can } from "@/lib/permissions";
import type { AuthContext } from "@/lib/session";
import type { BulkFeedbackInput, CreateFeedbackInput, ListFeedbackQuery } from "@/lib/validations/feedback";
import type { FeedbackStatus } from "@prisma/client";

const feedbackSelect = {
  id: true,
  content: true,
  channel: true,
  customerLabel: true,
  status: true,
  sentiment: true,
  sentimentScore: true,
  featureArea: true,
  explanation: true,
  classificationStatus: true,
  classificationError: true,
  submittedAt: true,
  createdAt: true,
  themes: { select: { theme: { select: { id: true, name: true } } } },
} satisfies Prisma.FeedbackSelect;

// Every function below takes the AuthContext and puts ctx.workspaceId in the WHERE clause.
// Looking up by id alone (findUnique({ id })) is forbidden — it is how cross-tenant leaks happen.

/** Failure details are for people who can act on them; read-only roles do not see them. */
function mask<T extends { classificationError: string | null }>(ctx: AuthContext, row: T): T {
  if (can(ctx.role, "feedback:classify")) return row;
  return Object.assign({}, row, { classificationError: null }) as T;
}

const MAX_SEARCH_MATCHES = 5000;

/**
 * Full-text search (Postgres tsvector, English stemming, web-search syntax such as "quoted phrase" and -exclude)
 * plus a substring match on the customer label. Always scoped to the workspace.
 */
async function searchFeedbackIds(workspaceId: string, q: string): Promise<string[]> {
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT id FROM "Feedback"
    WHERE "workspaceId" = ${workspaceId}
      AND (to_tsvector('english', "content") @@ websearch_to_tsquery('english', ${q}) OR "customerLabel" ILIKE ${like})
    LIMIT ${MAX_SEARCH_MATCHES}`;
  return rows.map((r) => r.id);
}

/** The WHERE clause for an inbox query. Shared by the list and the CSV export so they can never disagree. */
async function buildWhere(ctx: AuthContext, query: ListFeedbackQuery): Promise<Prisma.FeedbackWhereInput> {
  const ids = query.q ? await searchFeedbackIds(ctx.workspaceId, query.q) : null;
  const submittedAt: Prisma.DateTimeFilter | undefined =
    query.from || query.to
      ? { ...(query.from && { gte: query.from }), ...(query.to && { lt: new Date(query.to.getTime() + 86_400_000) }) }
      : undefined;
  return {
    workspaceId: ctx.workspaceId,
    ...(ids && { id: { in: ids } }),
    ...(query.channel && { channel: query.channel }),
    ...(query.status && { status: query.status }),
    ...(query.sentiment && { sentiment: query.sentiment }),
    ...(query.customer && { customerLabel: { equals: query.customer, mode: "insensitive" as const } }),
    ...(submittedAt && { submittedAt }),
    // theme id is matched together with workspaceId, so a foreign theme id simply matches nothing
    ...(query.theme && { themes: { some: { themeId: query.theme, workspaceId: ctx.workspaceId } } }),
  };
}

export async function listFeedback(ctx: AuthContext, query: ListFeedbackQuery) {
  const where = { ...(await buildWhere(ctx, query)), workspaceId: ctx.workspaceId }; // workspace pinned again, belt and braces
  const [items, total] = await Promise.all([
    prisma.feedback.findMany({
      where,
      select: feedbackSelect,
      orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.feedback.count({ where }),
  ]);
  return {
    items: items.map((i) => mask(ctx, i)),
    page: query.page,
    pageSize: query.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
  };
}

export const MAX_EXPORT_ROWS = 5000;

/** Every feedback item matching the filters (ignoring paging), newest first, capped at MAX_EXPORT_ROWS. */
export async function exportFeedback(ctx: AuthContext, query: ListFeedbackQuery) {
  const where = { ...(await buildWhere(ctx, query)), workspaceId: ctx.workspaceId };
  const rows = await prisma.feedback.findMany({
    where,
    select: feedbackSelect,
    orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
    take: MAX_EXPORT_ROWS + 1,
  });
  return { items: rows.slice(0, MAX_EXPORT_ROWS).map((i) => mask(ctx, i)), truncated: rows.length > MAX_EXPORT_ROWS };
}

export async function listThemeOptions(ctx: AuthContext) {
  return prisma.theme.findMany({
    where: { workspaceId: ctx.workspaceId, feedback: { some: {} } },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}

/** Bulk status change / delete. Ids from other workspaces match nothing, so `affected` can be lower than `requested`. */
export async function bulkFeedback(ctx: AuthContext, input: BulkFeedbackInput) {
  const where = { id: { in: input.ids }, workspaceId: ctx.workspaceId };
  const { count } =
    input.action === "status"
      ? await prisma.feedback.updateMany({ where, data: { status: input.status } })
      : await prisma.feedback.deleteMany({ where });
  return { requested: input.ids.length, affected: count };
}

export async function getFeedback(ctx: AuthContext, id: string) {
  const row = await prisma.feedback.findFirst({ where: { id, workspaceId: ctx.workspaceId }, select: feedbackSelect });
  if (!row) throw notFound("Feedback");
  return mask(ctx, row);
}

export async function createFeedback(ctx: AuthContext, input: CreateFeedbackInput) {
  const submittedAt = input.submittedAt ?? new Date();
  const contentHash = feedbackHash(input.content, input.channel, input.customerLabel, submittedAt);
  try {
    return await prisma.feedback.create({
      data: {
        workspaceId: ctx.workspaceId,
        content: input.content,
        channel: input.channel,
        customerLabel: input.customerLabel,
        submittedAt,
        contentHash,
        classificationStatus: ClassificationStatus.PENDING, // queued for AI classification (Phase 3)
      },
      select: feedbackSelect,
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw conflict("DUPLICATE_FEEDBACK", "This feedback was already added.");
    }
    throw err;
  }
}

export async function updateFeedbackStatus(ctx: AuthContext, id: string, status: FeedbackStatus) {
  // updateMany with workspaceId in WHERE: a guessed id from another tenant matches zero rows.
  const { count } = await prisma.feedback.updateMany({ where: { id, workspaceId: ctx.workspaceId }, data: { status } });
  if (count === 0) throw notFound("Feedback");
  return getFeedback(ctx, id);
}

export async function deleteFeedback(ctx: AuthContext, id: string) {
  const { count } = await prisma.feedback.deleteMany({ where: { id, workspaceId: ctx.workspaceId } });
  if (count === 0) throw notFound("Feedback");
}

export async function getWorkspaceFeedbackSummary(ctx: AuthContext) {
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [total, newCount, thisWeek] = await Promise.all([
    prisma.feedback.count({ where: { workspaceId: ctx.workspaceId } }),
    prisma.feedback.count({ where: { workspaceId: ctx.workspaceId, status: "NEW" } }),
    prisma.feedback.count({ where: { workspaceId: ctx.workspaceId, submittedAt: { gte: weekAgo } } }),
  ]);
  return { total, newCount, thisWeek };
}
