import { ok, parseQuery, withAuth } from "@/lib/api";
import { customersQuerySchema } from "@/lib/validations/customers";
import { listCustomers } from "@/services/customer.service";

export const dynamic = "force-dynamic";

/** Feedback grouped by customer, with a transparent health verdict (see src/lib/customer-health.ts). */
export const GET = withAuth("analytics:read", async (ctx, req) => ok(await listCustomers(ctx, parseQuery(req, customersQuerySchema))));
