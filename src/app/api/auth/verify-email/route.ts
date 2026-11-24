import { z } from "zod";
import { ok, parseJson, withErrors } from "@/lib/api";
import { clientIp, enforce, resetRules } from "@/lib/rate-limit";
import { verifyEmailWithToken } from "@/services/email-verification.service";

export const dynamic = "force-dynamic";

const schema = z.object({ token: z.string().min(20).max(200) });

export const POST = withErrors(async (req) => {
  await enforce(resetRules(clientIp(req.headers)));
  const { token } = await parseJson(req, schema);
  await verifyEmailWithToken(token);
  return ok({ verified: true });
});
