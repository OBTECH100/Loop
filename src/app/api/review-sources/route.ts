import { created, ok, parseJson, withAuth } from "@/lib/api";
import { addReviewSourceSchema } from "@/lib/validations/review-sources";
import { addSource, listSources } from "@/services/review-source.service";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // the first import reads up to 10 pages from Apple

export const GET = withAuth("feedback:read", async (ctx) => ok(await listSources(ctx)));

export const POST = withAuth("feedback:write", async (ctx, req) => created(await addSource(ctx, await parseJson(req, addReviewSourceSchema))));
