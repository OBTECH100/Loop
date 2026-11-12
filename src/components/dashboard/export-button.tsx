"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

/** Downloads the numbers currently shown on screen as CSV, built in the browser from the page's own data. */
export function ExportButton({ filename, rows }: { filename: string; rows: (string | number | null)[][] }) {
  const { toast } = useToast();
  const run = () => {
    // Prefix risky leading characters so spreadsheet apps never run a cell as a formula.
    const safe = (v: string | number | null) => {
      const s = v === null ? "" : String(v);
      return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
    };
    const csv = rows.map((r) => r.map(safe).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    toast({ tone: "success", title: "Export ready", description: filename });
  };
  return (
    <Button variant="secondary" onClick={run}>
      <Download size={16} aria-hidden="true" />
      Export
    </Button>
  );
}
