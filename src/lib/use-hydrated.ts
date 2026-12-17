"use client";

import { useEffect, useState } from "react";

/**
 * False on the server and until the page's JavaScript has attached. Forms that collect passwords keep their submit button
 * disabled until then: a submission BEFORE React's handler exists is a native browser submission, and with the default
 * method (GET) that puts the email and password into the URL (history, server logs, Referer headers).
 */
export function useHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  return hydrated;
}
