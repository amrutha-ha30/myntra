"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { signIn, signUp } from "@/lib/auth-client";
import { safeInternalRedirect } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/fields";
import { useToast } from "@/components/providers";

interface AuthFormProps {
  mode: "sign-in" | "sign-up";
}

export function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const nextUrl = safeInternalRedirect(searchParams.get("next"), "/builder");

  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      if (mode === "sign-up") {
        const res = await signUp.email({
          name: name.trim(),
          email: email.trim(),
          password,
        });
        if (res.error) {
          setError(res.error.message ?? "Could not create your account.");
          return;
        }
        notify({
          title: "Welcome to FitTogether",
          description: "Your account is ready and your outfit draft is preserved.",
          tone: "success",
        });
      } else {
        const res = await signIn.email({
          email: email.trim(),
          password,
        });
        if (res.error) {
          setError(res.error.message ?? "Invalid email or password.");
          return;
        }
        notify({
          title: "Signed in",
          description: "Returning you to your shopping flow.",
          tone: "success",
        });
      }

      await queryClient.invalidateQueries({ queryKey: ["me"] });
      router.push(nextUrl);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-6 sm:py-10">
      <div className="ft-card p-6 sm:p-8 space-y-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[var(--ft-brand)]">
            FitTogether Account
          </p>
          <h1 className="mt-1.5 text-2xl font-bold text-[var(--ft-ink)]">
            {mode === "sign-in" ? "Sign in to continue" : "Create your account"}
          </h1>
          <p className="mt-1 text-xs text-[var(--ft-ink-muted)]">
            Signing in lets you save outfits, persist your cart, place mock orders, and save your fit profile. Any unsaved outfit draft stays intact.
          </p>
        </div>

        {error ? (
          <div
            role="alert"
            className="rounded-lg border border-[#fecaca] bg-[var(--ft-danger-soft)] p-3 text-xs font-medium text-[var(--ft-danger)]"
          >
            {error}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "sign-up" ? (
            <div>
              <Label htmlFor="auth-name">Display Name</Label>
              <Input
                id="auth-name"
                required
                minLength={2}
                maxLength={80}
                autoComplete="name"
                placeholder="e.g. Aarav Mehta"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1"
              />
            </div>
          ) : null}

          <div>
            <Label htmlFor="auth-email">Email</Label>
            <Input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1"
            />
          </div>

          <div>
            <Label htmlFor="auth-password">Password</Label>
            <Input
              id="auth-password"
              type="password"
              required
              minLength={8}
              autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1"
            />
          </div>

          <Button type="submit" size="lg" className="w-full" disabled={submitting}>
            {submitting
              ? mode === "sign-in"
                ? "Signing in..."
                : "Creating account..."
              : mode === "sign-in"
                ? "Sign in"
                : "Create account"}
          </Button>
        </form>

        <div className="border-t border-[var(--ft-border)] pt-4 text-center text-xs text-[var(--ft-ink-muted)]">
          {mode === "sign-in" ? (
            <>
              New to FitTogether?{" "}
              <Link
                href={`/sign-up?next=${encodeURIComponent(nextUrl)}`}
                className="font-semibold text-[var(--ft-brand)] hover:underline"
              >
                Create an account
              </Link>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <Link
                href={`/sign-in?next=${encodeURIComponent(nextUrl)}`}
                className="font-semibold text-[var(--ft-brand)] hover:underline"
              >
                Sign in
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
