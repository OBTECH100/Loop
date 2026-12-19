"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, inputClass } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { apiFetch, ClientApiError } from "@/lib/client-api";

export function WorkspaceForm({ name, canEdit }: { name: string; canEdit: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await apiFetch("/api/workspaces/current", { method: "PATCH", body: { name: String(new FormData(e.currentTarget).get("name")) } });
      toast({ tone: "success", title: "Workspace name saved" });
      router.refresh();
    } catch (error) {
      setErr(error instanceof ClientApiError ? (error.fieldErrors?.name?.[0] ?? error.message) : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="max-w-md space-y-4">
      <FormAlert message={err} />
      <Field label="Workspace name" htmlFor="name" hint={canEdit ? undefined : "Only admins can change this."}>
        <input id="name" name="name" defaultValue={name} disabled={!canEdit} className={inputClass} />
      </Field>
      {canEdit && (
        <Button type="submit" loading={busy}>
          {busy ? "Saving…" : "Save name"}
        </Button>
      )}
    </form>
  );
}
