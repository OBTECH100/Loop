"use client";

import { useState } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, inputClass } from "@/components/ui/field";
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

export function MembersPanel({ members, currentUserId }: { members: Member[]; currentUserId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const hydrated = useHydrated();

  const report = (err: unknown) => {
    if (err instanceof ClientApiError) {
      setFieldErrors(err.fieldErrors ?? {});
      setError(err.fieldErrors ? null : err.message);
    } else setError("Request failed. Try again.");
  };

  async function changeRole(id: string, role: string) {
    setError(null);
    try {
      await apiFetch(`/api/workspaces/members/${id}`, { method: "PATCH", body: { role } });
      router.refresh();
    } catch (e) {
      report(e);
      router.refresh();
    }
  }
  async function remove(m: Member) {
    if (!confirm(`Remove ${m.name} from this workspace? They will lose access immediately.`)) return;
    setError(null);
    try {
      await apiFetch(`/api/workspaces/members/${m.id}`, { method: "DELETE" });
      router.refresh();
    } catch (e) {
      report(e);
    }
  }
  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    setBusy(true);
    setError(null);
    setFieldErrors({});
    const f = new FormData(formEl);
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
      formEl.reset();
      router.refresh();
    } catch (err) {
      report(err);
    } finally {
      setBusy(false);
    }
  }
  const fe = (k: string) => fieldErrors[k]?.[0];

  return (
    <div className="space-y-6">
      <FormAlert message={error} />
      <div className="overflow-x-auto rounded-xl border border-surface-line">
        <table className="w-full min-w-[34rem] text-left text-sm">
          <thead className="bg-surface text-ink-soft">
            <tr>
              <th className="px-4 py-2 font-medium">Member</th>
              <th className="px-4 py-2 font-medium">Role</th>
              <th className="px-4 py-2 font-medium">Joined</th>
              <th className="px-4 py-2">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-line">
            {members.map((m) => (
              <tr key={m.id}>
                <td className="px-4 py-3">
                  <p className="font-medium text-ink">
                    {m.name}
                    {m.id === currentUserId && <span className="ml-2 text-xs text-ink-faint">(you)</span>}
                  </p>
                  <p className="text-xs text-ink-faint">{m.email}</p>
                </td>
                <td className="px-4 py-3">
                  <label className="sr-only" htmlFor={`role-${m.id}`}>
                    Role for {m.name}
                  </label>
                  <select
                    id={`role-${m.id}`}
                    defaultValue={m.role}
                    onChange={(e) => changeRole(m.id, e.target.value)}
                    className="h-8 rounded-lg border border-surface-line bg-white px-2"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABEL[r]}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-3 text-ink-soft">{format(new Date(m.createdAt), "d MMM yyyy")}</td>
                <td className="px-4 py-3 text-right">
                  {m.id !== currentUserId && (
                    <Button variant="danger" size="sm" onClick={() => remove(m)}>
                      Remove
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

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
  );
}
