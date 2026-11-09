import { prisma } from "@/lib/prisma";
import { feedbackHash } from "@/lib/server-utils";
import { parseFeedbackCsv, type RowError } from "@/lib/csv";
import type { AuthContext } from "@/lib/session";

export interface ImportSummary {
  totalRows: number;
  imported: number;
  duplicates: number;
  invalid: number;
  /** First 100 problems; `invalid + duplicates` may be larger than this list. */
  errors: RowError[];
}

const ERROR_LIST_CAP = 100;
const CHUNK = 1000;

export async function importFeedbackCsv(ctx: AuthContext, text: string): Promise<ImportSummary> {
  const parsed = parseFeedbackCsv(text);
  const errors: RowError[] = [...parsed.errors];
  let duplicates = 0;

  // 1) duplicates inside the file
  const seen = new Set<string>();
  const candidates = [];
  for (const r of parsed.rows) {
    const contentHash = feedbackHash(r.content, r.channel, r.customerLabel, r.submittedAt);
    if (seen.has(contentHash)) {
      duplicates++;
      errors.push({ row: r.row, message: "Duplicate of an earlier row in this file." });
      continue;
    }
    seen.add(contentHash);
    candidates.push({ ...r, contentHash });
  }

  // 2) duplicates already stored in THIS workspace
  const existing = new Set<string>();
  const hashes = candidates.map((c) => c.contentHash);
  for (let i = 0; i < hashes.length; i += CHUNK) {
    const found = await prisma.feedback.findMany({
      where: { workspaceId: ctx.workspaceId, contentHash: { in: hashes.slice(i, i + CHUNK) } },
      select: { contentHash: true },
    });
    found.forEach((f) => existing.add(f.contentHash));
  }
  const toInsert = candidates.filter((c) => {
    if (!existing.has(c.contentHash)) return true;
    duplicates++;
    errors.push({ row: c.row, message: "Already exists in this workspace." });
    return false;
  });

  // 3) insert atomically; skipDuplicates also covers a concurrent import racing us
  let imported = 0;
  if (toInsert.length) {
    imported = await prisma.$transaction(async (tx) => {
      const res = await tx.feedback.createMany({
        data: toInsert.map((c) => ({
          workspaceId: ctx.workspaceId,
          content: c.content,
          channel: c.channel,
          customerLabel: c.customerLabel,
          submittedAt: c.submittedAt,
          contentHash: c.contentHash, // classificationStatus defaults to PENDING
        })),
        skipDuplicates: true,
      });
      return res.count;
    });
    duplicates += toInsert.length - imported;
  }

  errors.sort((a, b) => a.row - b.row);
  return { totalRows: parsed.totalRows, imported, duplicates, invalid: parsed.errors.length, errors: errors.slice(0, ERROR_LIST_CAP) };
}
