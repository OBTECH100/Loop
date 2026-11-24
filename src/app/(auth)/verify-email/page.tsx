import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard, AuthFooter } from "@/components/auth/auth-card";
import { VerifyEmailClient } from "@/components/auth/verify-email-client";
import { authLink } from "@/components/auth/auth-styles";

// The link carries a secret, so the browser must not pass this page's address on to anyone else.
export const metadata: Metadata = { title: "Confirm your email", referrer: "no-referrer" };
export const dynamic = "force-dynamic";

export default function VerifyEmailPage({ searchParams }: { searchParams?: { token?: string | string[] } }) {
  const token = typeof searchParams?.token === "string" ? searchParams.token : "";
  return (
    <>
      <AuthCard title="Confirm your email" description="One moment while we confirm your email address.">
        <VerifyEmailClient token={token} />
      </AuthCard>
      <AuthFooter>
        <Link href="/login" className={authLink}>
          Back to sign in
        </Link>
      </AuthFooter>
    </>
  );
}
