import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  // Demo accounts exist only after `npm run db:seed`, so the shortcut is never offered in production.
  return <LoginForm showDemo={process.env.NODE_ENV !== "production"} />;
}
