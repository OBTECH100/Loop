import { ok, parseQuery, withAuth } from "@/lib/api";
import { searchAppsQuerySchema } from "@/lib/validations/review-sources";
import { searchApps } from "@/services/review-source.service";

export const dynamic = "force-dynamic";

export const GET = withAuth("feedback:write", async (_ctx, req) => {
  const { term, country } = parseQuery(req, searchAppsQuerySchema);
  return ok(await searchApps(term, country));
});
