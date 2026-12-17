import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { inputClass } from "@/components/ui/field";
import { requirePageContext } from "@/lib/guards";
import { RECENT_DAYS, type CustomerHealth } from "@/lib/customer-health";
import { customersQuerySchema } from "@/lib/validations/customers";
import { listCustomers } from "@/services/customer.service";

export const metadata: Metadata = { title: "Customers" };
export const dynamic = "force-dynamic";

const HEALTH: Record<CustomerHealth, { label: string; className: string }> = {
  at_risk: { label: "At risk", className: "bg-negative-50 text-negative-700" },
  watch: { label: "Watch", className: "bg-neutral-50 text-neutral-700" },
  happy: { label: "Happy", className: "bg-positive-50 text-positive-700" },
  unknown: { label: "Not enough data", className: "bg-surface text-ink-soft" },
};

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export default async function CustomersPage({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  const ctx = await requirePageContext("analytics:read");
  const parsed = customersQuerySchema.safeParse({
    sort: searchParams.sort || undefined,
    page: searchParams.page || undefined,
    q: searchParams.q || undefined,
  });
  const query = parsed.success ? parsed.data : customersQuerySchema.parse({});
  const { items, summary, total, totalPages } = await listCustomers(ctx, query);
  const link = (page: number) =>
    `/customers?${new URLSearchParams({ sort: query.sort, ...(query.q && { q: query.q }), page: String(page) }).toString()}`;

  return (
    <>
      <PageHeader
        title="Customers"
        description={`Feedback grouped by the customer it came from. Health looks at the last ${RECENT_DAYS} days of classified feedback.`}
      />
      <div className="mb-5 grid gap-4 sm:grid-cols-4">
        {[
          ["Customers", summary.customers, ""],
          ["At risk", summary.atRisk, "text-negative-700"],
          ["Watch", summary.watch, "text-neutral-700"],
          ["Happy", summary.happy, "text-positive-700"],
        ].map(([label, value, tone]) => (
          <Card key={String(label)} className="p-4">
            <p className="text-xs text-ink-soft">{label}</p>
            <p className={`mt-1 text-2xl font-semibold ${tone || "text-ink"}`}>{value}</p>
          </Card>
        ))}
      </div>

      <form method="get" role="search" aria-label="Customer filters" className="mb-4 flex flex-wrap items-end gap-3">
        <div className="w-full sm:w-64">
          <input name="q" defaultValue={query.q} placeholder="Search customers" aria-label="Search customers" className={inputClass} />
        </div>
        <div className="w-full sm:w-56">
          <select name="sort" defaultValue={query.sort} aria-label="Sort" className={inputClass}>
            <option value="risk">Most at risk first</option>
            <option value="volume">Most feedback</option>
            <option value="recent">Most recent</option>
          </select>
        </div>
        <Button type="submit" variant="secondary">
          Apply
        </Button>
      </form>

      <Card>
        {items.length === 0 ? (
          <EmptyState
            title={query.q ? "No customers match that search" : "No customers yet"}
            description={query.q ? "Try a different name." : "Customers appear here when feedback includes a customer name."}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="border-b border-surface-line text-ink-soft">
                <tr>
                  <th className="px-5 py-3 font-medium">Customer</th>
                  <th className="px-3 py-3 font-medium">Health</th>
                  <th className="px-3 py-3 font-medium">Feedback</th>
                  <th className="px-3 py-3 font-medium">Last {RECENT_DAYS} days</th>
                  <th className="px-3 py-3 font-medium">Last heard</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-line">
                {items.map((c) => (
                  <tr key={c.name.toLowerCase()}>
                    <td className="px-5 py-3">
                      <Link href={`/inbox?customer=${encodeURIComponent(c.name)}`} className="font-medium text-ink hover:underline">
                        {c.name}
                      </Link>
                      {c.generic && <Badge className="ml-2">Generic label</Badge>}
                    </td>
                    <td className="px-3 py-3">
                      <span title={c.reason}>
                        <Badge className={HEALTH[c.health].className}>{HEALTH[c.health].label}</Badge>
                      </span>
                    </td>
                    <td className="px-3 py-3 text-ink-soft">
                      {c.total}{" "}
                      <span className="text-xs text-ink-faint">
                        ({c.negative} negative, {c.positive} positive)
                      </span>
                    </td>
                    <td className="px-3 py-3 text-ink-soft">
                      {c.recentTotal === 0 ? "None" : `${c.recentTotal} (${c.recentNegative} negative)`}
                    </td>
                    <td className="px-3 py-3 text-ink-soft">{day(c.lastReceived)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {total > 0 && (
          <nav className="flex items-center justify-between border-t border-surface-line px-5 py-3 text-sm" aria-label="Pagination">
            <p className="text-ink-soft">
              Page {query.page} of {totalPages} · {total} {total === 1 ? "customer" : "customers"}
            </p>
            <div className="flex gap-2">
              {query.page > 1 && (
                <Link href={link(query.page - 1)}>
                  <Button variant="secondary" size="sm">
                    Previous
                  </Button>
                </Link>
              )}
              {query.page < totalPages && (
                <Link href={link(query.page + 1)}>
                  <Button variant="secondary" size="sm">
                    Next
                  </Button>
                </Link>
              )}
            </div>
          </nav>
        )}
      </Card>
    </>
  );
}
