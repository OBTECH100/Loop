import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard, AuthFooter } from "@/components/auth/auth-card";
import { DemoAccounts } from "@/components/auth/demo-accounts";
import { LoginForm } from "@/components/auth/login-form";
import { authLink } from "@/components/auth/auth-styles";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <>
      <AuthCard title="Welcome back" description="Sign in to your LOOP workspace to continue.">
        <LoginForm />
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
