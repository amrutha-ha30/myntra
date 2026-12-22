import { Suspense } from "react";
import { AuthForm } from "@/components/auth/auth-form";

export const metadata = { title: "Create account" };

export default function SignUpPage() {
  return (
    <Suspense fallback={<div className="text-sm text-[var(--ft-ink-muted)]">Loading...</div>}>
      <AuthForm mode="sign-up" />
    </Suspense>
  );
}
