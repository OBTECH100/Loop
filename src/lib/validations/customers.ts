import { z } from "zod";

export const customersQuerySchema = z.object({
  sort: z.enum(["risk", "volume", "recent"]).default("risk"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(120).optional(),
});
export type CustomersQuery = z.infer<typeof customersQuerySchema>;
