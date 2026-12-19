"use client";

import { useState } from "react";
<<<<<<< HEAD
import { useHydrated } from "@/lib/use-hydrated";
=======
import { cn } from "@/lib/utils";
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { Trash2, UserPlus } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Field, FormAlert, PasswordInput, inputClass, selectClass } from "@/components/ui/field";
import { RoleBadge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { apiFetch, ClientApiError } from "@/lib/client-api";
import { ROLES, ROLE_LABEL } from "@/lib/labels";
import type { Role } from "@prisma/client";

interface Member {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
}

const initials = (n: string) =>
  n
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("") || "?";

export function MembersPanel({ members, currentUserId }: { members: Member[]; currentUserId: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
<<<<<<< HEAD
  const hydrated = useHydrated();
=======
  const [invite, setInvite] = useState(false);
  const [removing, setRemoving] = useState<Member | null>(null);
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd

  const report = (err: unknown) => {
    if (err instanceof ClientApiError) {
      setFieldErrors(err.fieldErrors ?? {});
      setError(err.fieldErrors ? null : err.message);
    } else setError("Request failed. Try again.");
  };

  async function changeRole(m: Member, role: string) {
    try {
      await apiFetch(`/api/workspaces/members/${m.id}`, { method: "PATCH", body: { role } });
      toast({ tone: "success", title: "Role updated", description: `${m.name} is now ${ROLE_LABEL[role as Role]}.` });
    } catch (e) {
      toast({ tone: "error", title: "Could not change role", description: e instanceof Error ? e.message : undefined });
    }
    router.refresh();
  }
  async function remove(m: Member) {
    setBusy(true);
    try {
      await apiFetch(`/api/workspaces/members/${m.id}`, { method: "DELETE" });
      toast({ tone: "success", title: "Member removed", description: m.name });
      setRemoving(null);
      router.refresh();
    } catch (e) {
      toast({ tone: "error", title: "Could not remove member", description: e instanceof Error ? e.message : undefined });
    } finally {
      setBusy(false);
    }
  }
  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFieldErrors({});
    const f = new FormData(e.currentTarget);
    try {
      await apiFetch("/api/workspaces/members", {
        method: "POST",
        body: {
          name: String(f.get("name")),
          email: String(f.get("email")),
          role: String(f.get("role")),
          password: String(f.get("password")),
        },
      });
      toast({ tone: "success", title: "Member added", description: String(f.get("email")) });
      setInvite(false);
      router.refresh();
    } catch (err) {
      report(err);
    } finally {
      setBusy(false);
    }
  }
  const fe = (k: string) => fieldErrors[k]?.[0];

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-line px-5 py-4">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">Team members</h2>
          <p className="text-[13px] text-ink-soft">
            {members.length} {members.length === 1 ? "person has" : "people have"} access to this workspace.
          </p>
        </div>
        <Button
          onClick={() => {
            setError(null);
            setFieldErrors({});
            setInvite(true);
          }}
        >
          <UserPlus size={16} aria-hidden="true" /> Invite member
        </Button>
      </div>

      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="bg-surface text-xs uppercase tracking-wide text-ink-soft">
            <tr>
              <th className="px-5 py-2.5 font-medium">Member</th>
              <th className="px-5 py-2.5 font-medium">Role</th>
              <th className="px-5 py-2.5 font-medium">Joined</th>
              <th className="px-5 py-2.5">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-line">
            {members.map((m) => (
              <tr key={m.id} className="transition-colors hover:bg-surface">
                <td className="px-5 py-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-semibold text-surface-card">
                      {initials(m.name)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink">
                        {m.name}
                        {m.id === currentUserId && <span className="ml-2 text-xs font-normal text-ink-faint">(you)</span>}
                      </p>
                      <p className="truncate text-xs text-ink-faint">{m.email}</p>
                    </div>
                  </div>
                </td>
                <td className="px-5 py-3">
                  <div className="flex items-center gap-2">
                    <RoleBadge role={m.role} />
                    <label className="sr-only" htmlFor={`role-${m.id}`}>
                      Role for {m.name}
                    </label>
                    <select
                      id={`role-${m.id}`}
                      defaultValue={m.role}
                      onChange={(e) => changeRole(m, e.target.value)}
                      className={cn(selectClass, "h-8 w-auto py-0 text-[13px]")}
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABEL[r]}
                        </option>
                      ))}
                    </select>
                  </div>
                </td>
                <td className="px-5 py-3 text-ink-soft">{format(new Date(m.createdAt), "d MMM yyyy")}</td>
                <td className="px-5 py-3 text-right">
                  {m.id !== currentUserId && (
                    <Button variant="danger" size="sm" onClick={() => setRemoving(m)}>
                      <Trash2 size={13} aria-hidden="true" /> Remove
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

<<<<<<< HEAD
      <form method="post" onSubmit={add} className="space-y-4 rounded-xl border border-surface-line bg-white p-5" noValidate>
        <div>
          <h3 className="font-medium text-ink">Add a team member</h3>
          <p className="mt-1 text-sm text-ink-soft">
            Set a temporary password and share it securely. Email invitations are not available yet.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="m-name" error={fe("name")}>
            <input id="m-name" name="name" required className={inputClass} />
          </Field>
          <Field label="Email" htmlFor="m-email" error={fe("email")}>
            <input id="m-email" name="email" type="email" required className={inputClass} />
          </Field>
          <Field label="Role" htmlFor="m-role" error={fe("role")}>
            <select id="m-role" name="role" defaultValue="VIEWER" className={inputClass}>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Temporary password" htmlFor="m-password" error={fe("password")} hint="10+ characters with a letter and a number.">
            <input id="m-password" name="password" type="password" autoComplete="new-password" required className={inputClass} />
          </Field>
        </div>
        <Button type="submit" disabled={busy || !hydrated}>
          {busy ? "Adding…" : "Add member"}
        </Button>
      </form>
    </div>
=======
      <Dialog
        open={invite}
        onClose={() => setInvite(false)}
        title="Invite a team member"
        description="Set a temporary password and share it securely. Email invitations are not available yet."
      >
        <form onSubmit={add} className="space-y-4" noValidate>
          <FormAlert message={error} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Name" htmlFor="m-name" error={fe("name")}>
              <input id="m-name" name="name" required className={inputClass} />
            </Field>
            <Field label="Email" htmlFor="m-email" error={fe("email")}>
              <input id="m-email" name="email" type="email" required className={inputClass} />
            </Field>
            <Field label="Role" htmlFor="m-role" error={fe("role")}>
              <select id="m-role" name="role" defaultValue="VIEWER" className={selectClass}>
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Temporary password" htmlFor="m-password" error={fe("password")} hint="10+ characters with a letter and a number.">
              <PasswordInput id="m-password" name="password" autoComplete="new-password" required invalid={!!fe("password")} />
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setInvite(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              {busy ? "Adding…" : "Add member"}
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && remove(removing)}
        loading={busy}
        title={`Remove ${removing?.name ?? "this member"}?`}
        description="They will lose access to this workspace immediately."
        confirmLabel="Remove"
      />
    </Card>
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
  );
}
