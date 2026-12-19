import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard, AuthFooter } from "@/components/auth/auth-card";
import { RegisterForm } from "@/components/auth/register-form";
import { authLink } from "@/components/auth/auth-styles";
import { getAuthContext } from "@/lib/session";
import { googleEnabled } from "@/lib/google-config";

export const metadata: Metadata = { title: "Create account" };

export default async function RegisterPage() {
  if (await getAuthContext()) redirect("/dashboard");

  return (
    <>
      <AuthCard wide title="Create your account" description="Get started with LOOP and understand your customers in minutes.">
        <RegisterForm googleEnabled={googleEnabled()} />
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
