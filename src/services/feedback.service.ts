import { ClassificationStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { conflict, notFound } from "@/lib/errors";
import { feedbackHash } from "@/lib/server-utils";
import type { AuthContext } from "@/lib/session";
import type { CreateFeedbackInput, ListFeedbackQuery } from "@/lib/validations/feedback";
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
  submittedAt: true,
  createdAt: true,
  themes: { select: { theme: { select: { id: true, name: true } } } },
} satisfies Prisma.FeedbackSelect;

// Every function below takes the AuthContext and puts ctx.workspaceId in the WHERE clause.
// Looking up by id alone (findUnique({ id })) is forbidden — it is how cross-tenant leaks happen.

export async function listFeedback(ctx: AuthContext, query: ListFeedbackQuery) {
  const where: Prisma.FeedbackWhereInput = {
    workspaceId: ctx.workspaceId,
    ...(query.channel && { channel: query.channel }),
    ...(query.status && { status: query.status }),
    ...(query.sentiment && { sentiment: query.sentiment }),
    ...(query.q && {
      OR: [{ content: { contains: query.q, mode: "insensitive" } }, { customerLabel: { contains: query.q, mode: "insensitive" } }],
    }),
  };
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
  return { items, page: query.page, pageSize: query.pageSize, total, totalPages: Math.max(1, Math.ceil(total / query.pageSize)) };
}

export async function getFeedback(ctx: AuthContext, id: string) {
  const row = await prisma.feedback.findFirst({ where: { id, workspaceId: ctx.workspaceId }, select: feedbackSelect });
  if (!row) throw notFound("Feedback");
  return row;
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
