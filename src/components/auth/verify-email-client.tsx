"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { buttonClass } from "@/components/ui/button-styles";
import { authButton } from "@/components/auth/auth-styles";
import { SuccessBurst } from "@/components/auth/auth-bits";
import { apiFetch, ClientApiError } from "@/lib/client-api";

/**
 * Confirms the email when the page opens. It is done by the browser (a POST), not by loading the page, so mail scanners
 * that merely fetch links in the background cannot "click" it for the person.
 */
export function VerifyEmailClient({ token }: { token: string }) {
  const router = useRouter();
  const started = useRef(false); // React runs effects twice in development; confirm only once
  const [state, setState] = useState<"working" | "done" | "failed">(token ? "working" : "failed");
  const [message, setMessage] = useState("This confirmation link is incomplete. Request a new one from the sign-in page.");

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    apiFetch("/api/auth/verify-email", { method: "POST", body: { token } })
      .then(() => {
        setState("done");
        setTimeout(() => router.push("/login?verified=1"), 1400);
      })
      .catch((err) => {
        setMessage(err instanceof ClientApiError ? err.message : "Could not reach the server. Check your connection and try again.");
        setState("failed");
      });
  }, [token, router]);

  if (state === "done") return <SuccessBurst title="Email confirmed" subtitle="Taking you to sign in…" />;
  if (state === "failed")
    return (
      <div role="alert" className="text-center">
        <p className="rounded-lg bg-negative-50 px-3 py-2 text-sm text-negative-700">{message}</p>
        <p className="mt-3 text-sm text-ink-soft">Sign in with your email and password and choose “Resend the confirmation email”.</p>
        <Link href="/login" className={buttonClass("primary", "lg", `mt-5 ${authButton}`)}>
          Go to sign in
        </Link>
      </div>
    );
  return (
    <p role="status" className="text-center text-sm text-ink-soft">
      Confirming…
    </p>
  );
}
