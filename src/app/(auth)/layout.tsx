import { AuthBackdrop, AuthTicker } from "@/components/auth/auth-showcase";
import { AuthCard } from "@/components/auth/auth-card";
import { AuthChrome } from "@/components/auth/auth-chrome";

/** One centered card on an animated backdrop, the same on every screen size. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen overflow-hidden">
      <AuthBackdrop />
      <div className="relative z-10 mx-auto flex min-h-screen w-full flex-col items-center justify-center px-4 pb-10 pt-20">
        <AuthChrome />
        <AuthCard>{children}</AuthCard>
        <AuthTicker />
      </div>
    </div>
  );
}
