import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { asUser, authMock, jsonReq } from "../helpers/http";

vi.mock("@/lib/auth", () => authMock());
vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));

import { makeFeedback, makeWorkspace, resetDb, testPrisma } from "../helpers/db";
import { feedbackHash } from "@/lib/server-utils";
import { mockRuntime } from "../helpers/ai";
import { setAIRuntimeForTests } from "@/lib/ai";
import { MockEmbedder } from "@/lib/ai/mock";
import { backfillEmbeddings } from "@/services/embedding.service";
import { similarTo } from "@/services/similar.service";
import * as similarRoute from "@/app/api/feedback/[id]/similar/route";
import type { AuthContext } from "@/lib/session";

type World = Awaited<ReturnType<typeof makeWorkspace>>;
let A: World, B: World;
const ctxOf = (w: World): AuthContext => ({ userId: w.analyst.id, workspaceId: w.ws.id, role: "ANALYST", name: "t", email: "t" });
const emb = new MockEmbedder();
const cos = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i], 0) / (Math.hypot(...a) * Math.hypot(...b));

const BASE = "The PDF export crashes every time we try";
const NEAR = [
  "PDF export crashes every time on my iPad",
  "Exporting to PDF crashes every time",
  "The PDF export crashes every time we try again later",
];
const FAR = ["Love the onboarding checklist setup was easy", "Please add a dark mode for night use"];

async function mk(w: World, content: string) {
  return (await makeFeedback(w.ws.id, content)).id;
}
/** The same words from a DIFFERENT customer (the duplicate check is per customer and day, so this is allowed). */
async function mkFrom(w: World, content: string, customer: string) {
  const submittedAt = new Date();
  return (
    await testPrisma.feedback.create({
      data: {
        workspaceId: w.ws.id,
        content,
        channel: "SUPPORT_TICKET",
        customerLabel: customer,
        submittedAt,
        contentHash: feedbackHash(content, "SUPPORT_TICKET", customer, submittedAt),
      },
    })
  ).id;
}
const get = (id: string) => similarRoute.GET(jsonReq("GET", undefined, `http://localhost/api/feedback/${id}/similar`), { params: { id } });

beforeEach(async () => {
  await resetDb();
  A = await makeWorkspace("Acme");
  B = await makeWorkspace("Globex");
  setAIRuntimeForTests(mockRuntime());
  asUser(null);
});
afterEach(() => setAIRuntimeForTests(null));

describe("similar feedback", () => {
  it("returns the nearest items, closest first, excluding itself and unrelated ones, matching independently computed cosines", async () => {
    const base = await mk(A, BASE);
    const texts = [...NEAR, ...FAR];
    const ids = await Promise.all(texts.map((t) => mk(A, t)));
    await backfillEmbeddings(ctxOf(A), 100);

    const r = await similarTo(ctxOf(A), base);
    expect(r.indexed).toBe(true);
    const vecs = await emb.embed([BASE, ...texts]);
    const expected = texts
      .map((t, i) => ({ id: ids[i], sim: cos(vecs[0], vecs[i + 1]) }))
      .filter((x) => x.sim >= emb.minSimilarity)
      .sort((a, b) => b.sim - a.sim);
    expect(expected.length).toBeGreaterThanOrEqual(2); // the near items qualify
    expect(expected.length).toBeLessThan(texts.length); // and at least one unrelated item does not
    expect(r.similar.map((s) => s.id)).toEqual(expected.map((e) => e.id));
    r.similar.forEach((s, i) => expect(s.similarity).toBeCloseTo(expected[i].sim, 2));
    expect(r.similar.map((s) => s.id)).not.toContain(base);
    expect(r.similar[0]).toMatchObject({ channel: "SUPPORT_TICKET" });
    expect(r.veryClose).toBe(expected.filter((e) => e.sim >= emb.themeSimilarity).length);
  });

  it("counts near-duplicates (very close) separately from merely related items", async () => {
    const base = await mk(A, BASE);
    await mkFrom(A, BASE, "Other Co"); // exactly the same words, from another customer
    await mk(A, "PDF files and charts"); // related, but not a near-duplicate
    await backfillEmbeddings(ctxOf(A), 100);
    const r = await similarTo(ctxOf(A), base);
    expect(r.veryClose).toBeGreaterThanOrEqual(1);
    expect(r.similar[0].similarity).toBeGreaterThan(0.99);
  });

  it("shortens long content, and returns at most 5 by default", async () => {
    const base = await mk(A, BASE);
    await mk(A, Array(8).fill(BASE).join(". ")); // long, but made of the same words, so it is still similar
    for (let i = 0; i < 8; i++) await mk(A, `${BASE} variation ${i}`);
    await backfillEmbeddings(ctxOf(A), 100);
    const r = await similarTo(ctxOf(A), base);
    expect(r.similar).toHaveLength(5);
    const long = (await similarTo(ctxOf(A), base, 20)).similar.find((s) => s.content.endsWith("..."));
    expect(long?.content.length).toBeLessThanOrEqual(220);
  });

  it("never returns another workspace's feedback, even when the text is identical, and ids from another workspace are 404", async () => {
    const mine = await mk(A, BASE);
    const theirs = await mk(B, BASE);
    const theirsOnly = await mk(B, "Globex confidential pricing plan PDF export crashes");
    await mk(A, NEAR[0]);
    await backfillEmbeddings(ctxOf(A), 100);
    await backfillEmbeddings(ctxOf(B), 100);
    const r = await similarTo(ctxOf(A), mine);
    expect(r.similar.map((s) => s.id)).not.toContain(theirs);
    expect(JSON.stringify(r)).not.toMatch(/Globex|confidential/);
    asUser(A.analyst.id);
    for (const foreign of [theirs, theirsOnly, "does-not-exist"]) expect((await get(foreign)).status, foreign).toBe(404);
    asUser(B.analyst.id);
    expect((await get(mine)).status).toBe(404);
    const body = await (await get(theirs)).json();
    expect(body.data.similar.map((s: { id: string }) => s.id)).toEqual(
      [theirsOnly].filter((id) => body.data.similar.some((s: { id: string }) => s.id === id)),
    );
  });

  it("says so when the item has not been indexed, and ignores vectors made by a different model", async () => {
    const base = await mk(A, BASE);
    expect(await similarTo(ctxOf(A), base)).toEqual({ indexed: false, similar: [], veryClose: 0 });
    const other = await mk(A, NEAR[0]);
    const near2 = await mk(A, NEAR[1]);
    await backfillEmbeddings(ctxOf(A), 100);
    await testPrisma.$executeRaw`UPDATE "Embedding" SET model = 'some-older-model' WHERE "feedbackId" = ${other}`;
    const r = await similarTo(ctxOf(A), base);
    expect(r.similar.map((s) => s.id)).toEqual([near2]); // the older-model vector is not comparable, so it is skipped
  });

  it("API: readable by viewers, closed when signed out, rejects malformed ids", async () => {
    const base = await mk(A, BASE);
    await mk(A, NEAR[0]);
    await backfillEmbeddings(ctxOf(A), 100);
    expect((await get(base)).status).toBe(401);
    asUser(A.viewer.id);
    const res = await get(base);
    expect(res.status).toBe(200);
    expect((await res.json()).data.similar).toHaveLength(1);
    expect((await get("x".repeat(100))).status).toBe(400);
  });
});
