import { created, withAuth } from "@/lib/api";
import { badRequest } from "@/lib/errors";
import { simulateSchema } from "@/lib/validations/feedback";
import { simulateFeedback } from "@/services/simulation.service";

export const dynamic = "force-dynamic";

/** Optional JSON body: { count?: 1-50, channel?: Channel }. SIMULATION: generates sample data, not live integrations. */
export const POST = withAuth("feedback:write", async (ctx, req) => {
  const raw = await req.text();
  let body: unknown = {};
  if (raw.trim()) {
    try {
      body = JSON.parse(raw);
    } catch {
      throw badRequest("Request body must be valid JSON.");
    }
  }
  const { count, channel } = simulateSchema.parse(body);
  return created(await simulateFeedback(ctx, count, channel));
});
