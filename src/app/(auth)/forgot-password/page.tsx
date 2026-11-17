import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata: Metadata = { title: "Forgot Password" };

export default function ForgotPasswordPage() {
  return (
    <AuthCard
      title="Forgot Password"
      description="Enter your email address and your workspace admin will be asked to set a new temporary password for you."
      backHref="/login"
    >
      <ForgotPasswordForm />
    </AuthCard>
  );
}
