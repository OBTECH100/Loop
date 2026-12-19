"use client";

import { useCallback, useEffect, useState } from "react";
import type { AlertKind } from "@/lib/notifications";

const KEY = "loop.notifications";
const EVENT = "loop:notifications";

interface Prefs {
  muted: AlertKind[];
  read: string[];
}
const EMPTY: Prefs = { muted: [], read: [] };

function load(): Prefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const p = JSON.parse(raw) as Partial<Prefs>;
    return { muted: Array.isArray(p.muted) ? p.muted : [], read: Array.isArray(p.read) ? p.read.slice(-200) : [] };
  } catch {
    return EMPTY;
  }
}

function save(p: Prefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ muted: p.muted, read: p.read.slice(-200) }));
  } catch {
    /* storage unavailable: the choice lasts until the page closes */
  }
  window.dispatchEvent(new Event(EVENT));
}

/**
 * Which alert types are muted and which alerts were read. Stored in this browser only, so it is
 * per device, not per account. The bell and the notification centre stay in sync through one event.
 */
export function useNotificationPrefs() {
  const [prefs, setPrefs] = useState<Prefs>(EMPTY);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const sync = () => setPrefs(load());
    sync();
    setReady(true);
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const toggleMute = useCallback((kind: AlertKind) => {
    const cur = load();
    save({ ...cur, muted: cur.muted.includes(kind) ? cur.muted.filter((k) => k !== kind) : [...cur.muted, kind] });
  }, []);
  const markRead = useCallback((ids: string[]) => {
    const cur = load();
    const next = [...cur.read, ...ids.filter((i) => !cur.read.includes(i))];
    if (next.length !== cur.read.length) save({ ...cur, read: next });
  }, []);

  return { muted: prefs.muted, read: prefs.read, ready, toggleMute, markRead };
}
