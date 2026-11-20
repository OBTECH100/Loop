"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, FormAlert, inputClass, selectClass } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { apiFetch, ClientApiError } from "@/lib/client-api";
import { CHANNELS, CHANNEL_LABEL } from "@/lib/labels";

export function AddFeedbackForm() {
  const router = useRouter();

  // Opened from the command palette (Ctrl/⌘ K), either by hash on arrival or by event when already here.
  useEffect(() => {
    const open = () => {
      setOpen(true);
      history.replaceState(null, "", window.location.pathname + window.location.search);
    };
    if (window.location.hash === "#add") open();
    const on = (e: Event) => (e as CustomEvent).detail === "add" && open();
    window.addEventListener("loop:open", on);
    return () => window.removeEventListener("loop:open", on);
  }, []);
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const today = new Date().toISOString().slice(0, 10);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFieldErrors({});
    const f = new FormData(e.currentTarget);
    try {
      await apiFetch("/api/feedback", {
        method: "POST",
        body: {
          content: String(f.get("content")),
          channel: String(f.get("channel")),
          customerLabel: String(f.get("customerLabel") ?? ""),
          submittedAt: String(f.get("submittedAt")),
        },
      });
      toast({ tone: "success", title: "Feedback added" });
      setOpen(false);
      router.refresh();
    } catch (err) {
      if (err instanceof ClientApiError) {
        setFieldErrors(err.fieldErrors ?? {});
        setError(err.fieldErrors ? null : err.message);
      } else setError("Could not reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const fe = (k: string) => fieldErrors[k]?.[0];
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus size={16} aria-hidden="true" />
        Add feedback
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Add feedback" description="Record something a customer told you.">
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <FormAlert message={error} />
          <Field label="What did the customer say?" htmlFor="content" error={fe("content")}>
            <textarea id="content" name="content" rows={4} required className={inputClass} />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Channel" htmlFor="channel" error={fe("channel")}>
              <select id="channel" name="channel" className={selectClass} defaultValue="SUPPORT_TICKET">
                {CHANNELS.map((c) => (
                  <option key={c} value={c}>
                    {CHANNEL_LABEL[c]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Date received" htmlFor="submittedAt" error={fe("submittedAt")}>
              <input id="submittedAt" name="submittedAt" type="date" max={today} defaultValue={today} className={inputClass} />
            </Field>
          </div>
          <Field label="Customer (optional)" htmlFor="customerLabel" error={fe("customerLabel")}>
            <input id="customerLabel" name="customerLabel" className={inputClass} placeholder="Company or person" />
          </Field>
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              {busy ? "Saving…" : "Save feedback"}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
