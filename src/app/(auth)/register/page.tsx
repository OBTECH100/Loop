import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard, AuthFooter } from "@/components/auth/auth-card";
import { RegisterForm } from "@/components/auth/register-form";
import { authLink } from "@/components/auth/auth-styles";

export const metadata: Metadata = { title: "Create account" };

export default function RegisterPage() {
  return (
    <>
      <AuthCard wide title="Create your account" description="Get started with LOOP and understand your customers in minutes.">
        <RegisterForm />
      </AuthCard>
      <AuthFooter>
        Already have an account?{" "}
        <Link href="/login" className={authLink}>
          Sign in
        </Link>
      </AuthFooter>
    </>
  );
}
