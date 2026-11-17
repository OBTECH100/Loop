import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { DemoAccounts } from "@/components/auth/demo-accounts";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <div className="flex w-full flex-col items-center gap-4">
      <AuthCard title="Log in" description="Enter your email and password to securely access your LOOP workspace." backHref="/">
        <LoginForm />
      </AuthCard>
      {/* Demo accounts exist only after `npm run db:seed`, so the shortcut is never offered in production. */}
      {process.env.NODE_ENV !== "production" && <DemoAccounts />}
    </div>
  );
}
