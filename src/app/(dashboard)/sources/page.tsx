import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/card";
import { ReviewSources } from "@/components/sources/review-sources";
import { requirePageContext } from "@/lib/guards";
import { can } from "@/lib/permissions";
import { listSources } from "@/services/review-source.service";

export const metadata: Metadata = { title: "Review sources" };
export const dynamic = "force-dynamic";

export default async function SourcesPage() {
  const ctx = await requirePageContext("feedback:read");
  const sources = await listSources(ctx);
  return (
    <div className="max-w-4xl">
      <PageHeader title="Review sources" description="Connect an app and its store reviews flow into your feedback inbox." />
      <ReviewSources
        canEdit={can(ctx.role, "feedback:write")}
        sources={sources.map((s) => ({ ...s, lastSyncedAt: s.lastSyncedAt?.toISOString() ?? null, createdAt: s.createdAt.toISOString() }))}
      />
    </div>
  );
}
