"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, inputClass } from "@/components/ui/field";
import { apiFetch, ClientApiError } from "@/lib/client-api";

export function WorkspaceForm({ name, canEdit }: { name: string; canEdit: boolean }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await apiFetch("/api/workspaces/current", { method: "PATCH", body: { name: String(new FormData(e.currentTarget).get("name")) } });
      setMsg({ tone: "success", text: "Workspace name saved." });
      router.refresh();
    } catch (err) {
      setMsg({ tone: "error", text: err instanceof ClientApiError ? (err.fieldErrors?.name?.[0] ?? err.message) : "Could not save." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="max-w-md space-y-4">
      <FormAlert message={msg?.text ?? null} tone={msg?.tone} />
      <Field label="Workspace name" htmlFor="name" hint={canEdit ? undefined : "Only admins can change this."}>
        <input id="name" name="name" defaultValue={name} disabled={!canEdit} className={inputClass} />
      </Field>
      {canEdit && (
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save name"}
        </Button>
      )}
    </form>
  );
}
