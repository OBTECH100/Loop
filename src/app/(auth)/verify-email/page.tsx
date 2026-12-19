import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard, AuthFooter } from "@/components/auth/auth-card";
import { VerifyEmailForm } from "@/components/auth/verify-email-form";
import { authButton, authLink } from "@/components/auth/auth-styles";
import { buttonClass } from "@/components/ui/button-styles";
import { getAuthContext } from "@/lib/session";

export const metadata: Metadata = { title: "Verify your email" };
export const dynamic = "force-dynamic";

const looksLikeEmail = (v: string) => v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

export default async function VerifyEmailPage({ searchParams }: { searchParams?: { email?: string | string[]; sent?: string | string[] } }) {
  if (await getAuthContext()) redirect("/dashboard"); // already in; nothing to verify

  const raw = typeof searchParams?.email === "string" ? searchParams.email.trim().toLowerCase() : "";
  const email = looksLikeEmail(raw) ? raw : "";

  return (
    <>
      {email ? (
        <AuthCard title="Verify your email" description={`We sent a 6-digit code to ${email}. Enter it below to finish setting up your account.`}>
          <VerifyEmailForm email={email} emailFailed={searchParams?.sent === "0"} />
        </AuthCard>
      ) : (
        <AuthCard title="Verify your email" description="Create an account or sign in first, and we’ll send you a code to enter here.">
          <Link href="/register" className={buttonClass("primary", "lg", authButton)}>
            Create an account
          </Link>
        </AuthCard>
      )}
      <AuthFooter>
        <Link href="/login" className={authLink}>
          Back to sign in
        </Link>
      </AuthFooter>
    </>
  );
}
