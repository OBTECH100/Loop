import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard, AuthFooter } from "@/components/auth/auth-card";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { authLink } from "@/components/auth/auth-styles";
import { mailConfigured } from "@/lib/mailer";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  const emailEnabled = mailConfigured();
  return (
    <>
      <AuthCard
        title="Reset your password"
        description={
          emailEnabled
            ? "Enter your email address and we’ll send you a link to choose a new password."
            : "Enter your email address and your workspace admin will be asked to set a new temporary password for you."
        }
      >
        <ForgotPasswordForm emailEnabled={emailEnabled} />
      </AuthCard>
      <AuthFooter>
        Remembered it?{" "}
        <Link href="/login" className={authLink}>
          Back to sign in
        </Link>
      </AuthFooter>
    </>
  );
}
