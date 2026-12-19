import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard, AuthFooter } from "@/components/auth/auth-card";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { authLink } from "@/components/auth/auth-styles";
import { authButton } from "@/components/auth/auth-styles";
import { buttonClass } from "@/components/ui/button-styles";
import { isResetTokenValid } from "@/services/password-reset.service";

// The link carries a secret, so the browser must not pass this page's address on to anyone else.
export const metadata: Metadata = { title: "Choose a new password", referrer: "no-referrer" };
export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({ searchParams }: { searchParams?: { token?: string | string[] } }) {
  const token = typeof searchParams?.token === "string" ? searchParams.token : "";
  const valid = await isResetTokenValid(token);

  return (
    <>
      {valid ? (
        <AuthCard title="Choose a new password" description="Use at least 10 characters, with a letter and a number.">
          <ResetPasswordForm token={token} />
        </AuthCard>
      ) : (
        <AuthCard title="This link has expired" description="Reset links work once and expire after an hour. Request a new one and we’ll start again.">
          <Link href="/forgot-password" className={buttonClass("primary", "lg", authButton)}>
            Request a new link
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
