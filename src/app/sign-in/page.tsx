import { Suspense } from "react";
import { AuthForm } from "@/components/auth/auth-form";

export const metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <Suspense fallback={<div className="text-sm text-[var(--ft-ink-muted)]">Loading...</div>}>
      <AuthForm mode="sign-in" />
    </Suspense>
  );
}
