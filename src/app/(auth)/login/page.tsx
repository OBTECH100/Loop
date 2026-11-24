import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard, AuthFooter } from "@/components/auth/auth-card";
import { DemoAccounts } from "@/components/auth/demo-accounts";
import { LoginForm } from "@/components/auth/login-form";
import { authLink } from "@/components/auth/auth-styles";
import { getAuthContext } from "@/lib/session";
import { safeRedirectPath } from "@/lib/redirect";
import { googleEnabled } from "@/lib/google-config";
import { oauthErrorMessage } from "@/lib/auth-errors";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams?: { callbackUrl?: string | string[]; error?: string | string[]; reset?: string | string[]; verified?: string | string[] } }) {
  const callbackUrl = typeof searchParams?.callbackUrl === "string" ? searchParams.callbackUrl : undefined;
  // Someone who is genuinely signed in has no use for this page. This checks the database, not just the cookie.
  if (await getAuthContext()) redirect(safeRedirectPath(callbackUrl));

  return (
    <>
      <AuthCard title="Welcome back" description="Sign in to your LOOP workspace to continue.">
        <LoginForm
          callbackUrl={callbackUrl}
          googleEnabled={googleEnabled()}
          initialError={oauthErrorMessage(searchParams?.error)}
          notice={
            searchParams?.reset === "1"
              ? "Your password was updated. Sign in with your new password."
              : searchParams?.verified === "1"
                ? "Email confirmed. You can sign in now."
                : null
          }
        />
      </AuthCard>
      <AuthFooter>
        New to LOOP?{" "}
        <Link href="/register" className={authLink}>
          Create an account
        </Link>
      </AuthFooter>
      {/* Demo accounts exist only after `npm run db:seed`, so the shortcut is never offered in production. */}
      {process.env.NODE_ENV !== "production" && (
        <div className="flex justify-center">
          <DemoAccounts />
        </div>
      )}
    </>
  );
}
