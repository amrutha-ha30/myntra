"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut, Save, Shield } from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { signOut } from "@/lib/auth-client";
import type { MeDTO, PreferredFit } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, SelectNative } from "@/components/ui/fields";
import { useToast } from "@/components/providers";

interface ProfileClientProps {
  initialMe: MeDTO;
  isGuestDemo?: boolean;
}

export function ProfileClient({ initialMe, isGuestDemo = false }: ProfileClientProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const [name, setName] = React.useState(initialMe.name);
  const [heightCm, setHeightCm] = React.useState(
    initialMe.fitProfile?.heightCm != null ? String(initialMe.fitProfile.heightCm) : "",
  );
  const [weightKg, setWeightKg] = React.useState(
    initialMe.fitProfile?.weightKg != null ? String(initialMe.fitProfile.weightKg) : "",
  );
  const [preferredFit, setPreferredFit] = React.useState<PreferredFit>(
    initialMe.fitProfile?.preferredFit ?? "REGULAR",
  );
  const [chestCm, setChestCm] = React.useState(
    initialMe.fitProfile?.chestCm != null ? String(initialMe.fitProfile.chestCm) : "",
  );
  const [waistCm, setWaistCm] = React.useState(
    initialMe.fitProfile?.waistCm != null ? String(initialMe.fitProfile.waistCm) : "",
  );
  const [hipCm, setHipCm] = React.useState(
    initialMe.fitProfile?.hipCm != null ? String(initialMe.fitProfile.hipCm) : "",
  );
  const [usualShoeSize, setUsualShoeSize] = React.useState(
    initialMe.fitProfile?.usualShoeSize != null ? String(initialMe.fitProfile.usualShoeSize) : "",
  );

  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const toNum = (v: string) => (v.trim() === "" ? null : Number(v));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiRequest<MeDTO>("/api/me/profile", {
        method: "PATCH",
        body: JSON.stringify({
          name: name.trim(),
          fitProfile: {
            heightCm: toNum(heightCm),
            weightKg: toNum(weightKg),
            preferredFit,
            chestCm: toNum(chestCm),
            waistCm: toNum(waistCm),
            hipCm: toNum(hipCm),
            usualShoeSize: toNum(usualShoeSize),
          },
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      notify({
        title: "Profile saved",
        description: "Your fit profile will pre-fill the Size & Fit Advisor.",
        tone: "success",
      });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    queryClient.clear();
    router.push("/");
    router.refresh();
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ft-ink)]">
            Profile &amp; Fit Preferences
          </h1>
          <p className="mt-1 text-sm text-[var(--ft-ink-muted)]">
            {isGuestDemo ? "Private guest session (isolated to your browser)" : initialMe.email}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={initialMe.role === "ADMIN" ? "brand" : "neutral"}>
            <Shield className="h-3 w-3" />
            {isGuestDemo ? "GUEST" : initialMe.role}
          </Badge>
          {isGuestDemo ? (
            <Button variant="outline" size="sm" asChild>
              <Link href="/sign-in">Sign in</Link>
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={handleSignOut}>
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </Button>
          )}
        </div>
      </div>

      {error ? (
        <div role="alert" className="rounded-xl border border-[#fecaca] bg-[var(--ft-danger-soft)] p-3 text-xs text-[var(--ft-danger)]">
          {error}
        </div>
      ) : null}

      <form onSubmit={handleSave} className="ft-card p-6 space-y-6">
        <div className="space-y-2">
          <Label htmlFor="profile-name">Display Name</Label>
          <Input
            id="profile-name"
            required
            minLength={2}
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="border-t border-[var(--ft-border)] pt-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-[var(--ft-ink)]">Saved Fit Profile</h2>
            <p className="text-xs text-[var(--ft-ink-muted)]">
              Measurements are stored only when you explicitly save here. They are never exposed on publicly shared outfits.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <Label htmlFor="prof-height">Height (cm)</Label>
              <Input
                id="prof-height"
                type="number"
                min={120}
                max={230}
                placeholder="e.g. 175"
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="prof-weight">Weight (kg)</Label>
              <Input
                id="prof-weight"
                type="number"
                min={30}
                max={200}
                placeholder="e.g. 70"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="prof-fit">Preferred Fit</Label>
              <SelectNative
                id="prof-fit"
                value={preferredFit}
                onChange={(e) => setPreferredFit(e.target.value as PreferredFit)}
                className="mt-1"
              >
                <option value="SLIM">Slim</option>
                <option value="REGULAR">Regular</option>
                <option value="RELAXED">Relaxed</option>
              </SelectNative>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <Label htmlFor="prof-chest">Chest (cm)</Label>
              <Input
                id="prof-chest"
                type="number"
                min={65}
                max={160}
                placeholder="Optional"
                value={chestCm}
                onChange={(e) => setChestCm(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="prof-waist">Waist (cm)</Label>
              <Input
                id="prof-waist"
                type="number"
                min={50}
                max={150}
                placeholder="Optional"
                value={waistCm}
                onChange={(e) => setWaistCm(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="prof-hip">Hip (cm)</Label>
              <Input
                id="prof-hip"
                type="number"
                min={65}
                max={165}
                placeholder="Optional"
                value={hipCm}
                onChange={(e) => setHipCm(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="prof-shoe">Shoe Size (UK)</Label>
              <Input
                id="prof-shoe"
                type="number"
                step="0.5"
                min={3}
                max={14}
                placeholder="Optional"
                value={usualShoeSize}
                onChange={(e) => setUsualShoeSize(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <Button type="submit" size="lg" disabled={saving}>
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save Profile"}
          </Button>
        </div>
      </form>
    </div>
  );
}
