"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, Search, Star, Trash2 } from "lucide-react";
import { Card, EmptyState } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, FormAlert, inputClass, selectClass } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { apiFetch, ClientApiError } from "@/lib/client-api";
import { STOREFRONTS } from "@/lib/app-store";

interface Source {
  id: string;
  name: string;
  developer: string | null;
  iconUrl: string | null;
  country: string;
  lastSyncedAt: string | null;
  lastSyncNew: number;
  lastError: string | null;
  reviewCount: number;
}
interface AppResult {
  externalId: string;
  name: string;
  developer: string | null;
  iconUrl: string | null;
  rating: number | null;
  ratingCount: number | null;
}

const countryName = (code: string) => STOREFRONTS.find((c) => c.code === code)?.name ?? code.toUpperCase();

function ago(iso: string | null): string {
  if (!iso) return "never";
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h} hr ago` : `${Math.round(h / 24)} days ago`;
}

function AppIcon({ url, name }: { url: string | null; name: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt="" width={48} height={48} className="h-12 w-12 shrink-0 rounded-xl border border-surface-line" /> : (
    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-lg font-semibold text-brand-700" aria-hidden="true">
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function ReviewSources({ sources, canEdit }: { sources: Source[]; canEdit: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const [term, setTerm] = useState("");
  const [country, setCountry] = useState("us");
  const [results, setResults] = useState<AppResult[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setSearching(true);
    setErr(null);
    try {
      setResults(await apiFetch<AppResult[]>(`/api/review-sources/search?term=${encodeURIComponent(term)}&country=${country}`));
    } catch (error) {
      setResults(null);
      setErr(error instanceof ClientApiError ? (error.fieldErrors?.term?.[0] ?? error.message) : "Search failed.");
    } finally {
      setSearching(false);
    }
  }

  async function add(app: AppResult) {
    setBusyId(app.externalId);
    setErr(null);
    try {
      const r = await apiFetch<{ added: number }>("/api/review-sources", {
        method: "POST",
        body: { externalId: app.externalId, name: app.name, developer: app.developer ?? undefined, iconUrl: app.iconUrl ?? undefined, country },
      });
      toast({ tone: "success", title: `${app.name} connected`, description: `${r.added} reviews added to your inbox.` });
      setResults(null);
      setTerm("");
      router.refresh();
    } catch (error) {
      setErr(error instanceof ClientApiError ? error.message : "Could not connect the app.");
    } finally {
      setBusyId(null);
    }
  }

  async function sync(s: Source) {
    setBusyId(s.id);
    try {
      const r = await apiFetch<{ added: number }>(`/api/review-sources/${s.id}/sync`, { method: "POST" });
      toast({ tone: "success", title: r.added ? `${r.added} new ${r.added === 1 ? "review" : "reviews"}` : "No new reviews", description: s.name });
      router.refresh();
    } catch (error) {
      toast({ tone: "error", title: "Could not check for reviews", description: error instanceof ClientApiError ? error.message : undefined });
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function remove(s: Source) {
    if (!window.confirm(`Disconnect ${s.name}? Reviews already in your inbox stay there.`)) return;
    setBusyId(s.id);
    try {
      await apiFetch(`/api/review-sources/${s.id}`, { method: "DELETE" });
      toast({ tone: "success", title: `${s.name} disconnected` });
      router.refresh();
    } catch (error) {
      toast({ tone: "error", title: error instanceof ClientApiError ? error.message : "Could not disconnect." });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {canEdit && (
        <Card className="p-5">
          <h2 className="text-[15px] font-semibold text-ink">Connect an app</h2>
          <p className="mt-1 text-sm text-ink-soft">Type the app’s name. LOOP finds it on the Apple App Store and imports its latest reviews.</p>
          <form onSubmit={search} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-end">
            <Field label="App name" htmlFor="app-term">
              <input id="app-term" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="e.g. Spotify" className={inputClass} required minLength={2} />
            </Field>
            <Field label="Country store" htmlFor="app-country">
              <select id="app-country" value={country} onChange={(e) => setCountry(e.target.value)} className={selectClass}>
                {STOREFRONTS.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Button type="submit" loading={searching} className="sm:mb-px">
              <Search size={16} aria-hidden="true" /> Search
            </Button>
          </form>
          <p className="mt-3 text-xs text-ink-faint">
            Google Play is not available yet: Google does not offer a public way to read another app’s reviews.
          </p>
          <div className="mt-3">
            <FormAlert message={err} />
          </div>

          {results && (
            <ul className="mt-4 divide-y divide-surface-line rounded-lg border border-surface-line" aria-label="Search results">
              {results.length === 0 && <li className="p-4 text-sm text-ink-soft">No apps found. Try the exact name shown on the App Store.</li>}
              {results.map((a) => {
                const already = sources.some((s) => s.name === a.name && s.country === country);
                return (
                  <li key={a.externalId} className="flex items-center gap-3 p-3">
                    <AppIcon url={a.iconUrl} name={a.name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-ink">{a.name}</p>
                      <p className="flex flex-wrap items-center gap-x-2 text-xs text-ink-soft">
                        <span className="truncate">{a.developer ?? "Unknown developer"}</span>
                        {a.rating !== null && (
                          <span className="inline-flex items-center gap-0.5">
                            <Star size={12} aria-hidden="true" /> {a.rating.toFixed(1)}
                            {a.ratingCount !== null && ` (${a.ratingCount.toLocaleString()})`}
                          </span>
                        )}
                      </p>
                    </div>
                    <Button size="sm" disabled={already} loading={busyId === a.externalId} onClick={() => add(a)}>
                      {already ? "Connected" : "Connect"}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}

      <section aria-label="Connected apps">
        <h2 className="mb-3 text-[15px] font-semibold text-ink">Connected apps</h2>
        {sources.length === 0 ? (
          <Card>
            <EmptyState
              title="No apps connected yet"
              description={canEdit ? "Search for your app above to start importing its reviews." : "An admin or analyst can connect an app here."}
            />
          </Card>
        ) : (
          <ul className="space-y-3">
            {sources.map((s) => (
              <li key={s.id}>
                <Card className="flex flex-wrap items-center gap-4 p-4">
                  <AppIcon url={s.iconUrl} name={s.name} />
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="truncate font-semibold text-ink">{s.name}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-soft">
                      <Badge>App Store · {countryName(s.country)}</Badge>
                      <span>{s.reviewCount.toLocaleString()} reviews in inbox</span>
                      <span>· checked {ago(s.lastSyncedAt)}</span>
                    </div>
                    {s.lastError && <p className="mt-1 text-xs font-medium text-negative-700">{s.lastError}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <Link href={`/inbox?q=${encodeURIComponent(s.name)}`} className="rounded-lg px-3 py-2 text-sm font-medium text-brand-700 hover:bg-surface-sunken">
                      View reviews
                    </Link>
                    {canEdit && (
                      <>
                        <Button variant="secondary" size="sm" loading={busyId === s.id} onClick={() => sync(s)}>
                          <RefreshCw size={14} aria-hidden="true" /> Check now
                        </Button>
                        <button
                          onClick={() => remove(s)}
                          disabled={busyId === s.id}
                          aria-label={`Disconnect ${s.name}`}
                          className="rounded-lg p-2 text-ink-soft hover:bg-surface-sunken hover:text-negative-700 disabled:opacity-50"
                        >
                          <Trash2 size={16} aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-ink-faint">
          Apple shares each country’s most recent reviews (up to about 500 on the first import). New reviews arrive when you press “Check now” or when the scheduled job runs.
        </p>
      </section>
    </div>
  );
}
