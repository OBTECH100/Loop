"use client";

import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function DashboardError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="mx-auto mt-16 max-w-md rounded-xl border border-surface-line bg-surface-card p-8 text-center shadow-card">
      <span className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-negative-50 text-negative-700">
        <AlertCircle size={20} aria-hidden="true" />
      </span>
      <h1 className="text-lg font-semibold text-ink">Something went wrong</h1>
      <p className="mt-2 text-sm text-ink-soft">
        We could not load this page. Your data is safe. Try again, and if it keeps happening let your admin know.
      </p>
      <Button className="mt-5" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
