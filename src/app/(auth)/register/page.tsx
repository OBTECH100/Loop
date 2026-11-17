import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { RegisterForm } from "@/components/auth/register-form";

export const metadata: Metadata = { title: "Create Account" };

export default function RegisterPage() {
  return (
    <AuthCard title="Create Account" description="Create an account to get started with LOOP and understand your customers." backHref="/">
      <RegisterForm />
    </AuthCard>
  );
}
