import { ok, withAuth } from "@/lib/api";
<<<<<<< HEAD
import { idParamSchema } from "@/lib/validations/workspace";
import { getReport } from "@/services/report.service";

export const dynamic = "force-dynamic";

export const GET = withAuth("reports:read", async (ctx, _req, params) => ok(await getReport(ctx, idParamSchema.parse(params.id))));
=======
import { deleteReport, getReport } from "@/services/report.service";

export const dynamic = "force-dynamic";

export const GET = withAuth("reports:read", async (ctx, _req, params) => ok(await getReport(ctx, String(params.id).slice(0, 64))));
export const DELETE = withAuth("reports:create", async (ctx, _req, params) => {
  await deleteReport(ctx, String(params.id).slice(0, 64));
  return ok({ deleted: true });
});
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
