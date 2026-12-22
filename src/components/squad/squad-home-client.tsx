"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Users, Sparkles, Lock } from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { WEDDING_PALETTE_PRESETS } from "@/schemas/squad";
import {
  AUDIENCE_LABELS,
  COLOR_FAMILY_LABELS,
  OCCASION_LABELS,
  PREFERRED_FIT_LABELS,
  SHOPPABLE_AUDIENCES,
} from "@/lib/constants";
import type { Audience, ColorFamily, Occasion, PreferredFit } from "@/types";
import type { SquadRoomDTO } from "@/server/services/squad.service";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label, SelectNative } from "@/components/ui/fields";
import { useToast } from "@/components/providers";

interface RoomSummary {
  id: string;
  inviteCode: string;
  name: string;
  occasion: Occasion;
  palette: ColorFamily[];
  status: "LOBBY" | "STYLED";
  harmonyScore: number | null;
  participantCount: number;
  isHost: boolean;
  updatedAt: string;
}

const SIZE_SUGGESTIONS: Record<Audience, string[]> = {
  MEN: ["S", "M", "L", "XL"],
  WOMEN: ["XS", "S", "M", "L", "XL"],
  KIDS: ["4Y", "6Y", "8Y", "10Y", "12Y"],
  UNISEX: ["S", "M", "L", "XL"],
};

export function SquadHomeClient({ initialRooms }: { initialRooms: RoomSummary[] }) {
  const router = useRouter();
  const { notify } = useToast();

  const [joinCode, setJoinCode] = React.useState("");
  const [name, setName] = React.useState("Riya's Sangeet");
  const [occasion, setOccasion] = React.useState<Occasion>("ETHNIC");
  const [palette, setPalette] = React.useState<ColorFamily[]>([
    "PINK_MAROON",
    "FESTIVE_GOLD",
    "WHITE_CREAM",
  ]);
  const [hostName, setHostName] = React.useState("");
  const [hostRole, setHostRole] = React.useState("Host");
  const [audience, setAudience] = React.useState<Audience>("WOMEN");
  const [budgetRupees, setBudgetRupees] = React.useState("5000");
  const [preferredFit, setPreferredFit] = React.useState<PreferredFit>("REGULAR");
  const [sizeLabel, setSizeLabel] = React.useState("M");
  const [creating, setCreating] = React.useState(false);

  const togglePaletteColor = (cf: ColorFamily) => {
    setPalette((prev) => {
      if (prev.includes(cf)) return prev.length > 1 ? prev.filter((x) => x !== cf) : prev;
      if (prev.length >= 4) return prev;
      return [...prev, cf];
    });
  };

  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (!cleaned) return;
    router.push(`/squad/${encodeURIComponent(cleaned)}`);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hostName.trim()) {
      notify({ title: "Enter your name", description: "Guests will see your name in the lobby.", tone: "error" });
      return;
    }
    setCreating(true);
    try {
      const room = await apiRequest<SquadRoomDTO>("/api/squad", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          occasion,
          palette,
          hostName: hostName.trim(),
          hostRole: hostRole.trim() || "Host",
          audience,
          budgetPaise: Math.max(50_000, Math.round((Number(budgetRupees) || 5000) * 100)),
          preferredFit,
          sizeLabel: sizeLabel || null,
        }),
      });
      notify({ title: "Squad Room created!", description: `Invite code: ${room.inviteCode}`, tone: "success" });
      router.push(`/squad/${room.inviteCode}`);
    } catch (err) {
      notify({
        title: "Could not create room",
        description: err instanceof Error ? err.message : "Please try again.",
        tone: "error",
      });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Badge tone="brand">Live Group Coordination · Demo Data</Badge>
          <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ft-ink)] flex items-center gap-2">
            <Users className="h-6 w-6 text-[var(--ft-brand)]" />
            Squad Room
          </h1>
          <p className="mt-1 text-sm text-[var(--ft-ink-muted)] max-w-2xl">
            Coordinate wedding outfits together across separate phones. Host sets the palette, everyone joins with private fit info, and our rule-based engine scores group harmony live.
          </p>
        </div>
      </div>

      {/* Quick Join */}
      <form onSubmit={handleJoinByCode} className="ft-card p-4 sm:p-5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
        <div className="flex-1">
          <Label htmlFor="squad-join-code">Join with Invite Code</Label>
          <Input
            id="squad-join-code"
            placeholder="e.g. RIYA42"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            className="mt-1 uppercase tracking-widest font-semibold"
            maxLength={10}
          />
        </div>
        <Button type="submit" variant="outline" size="lg" disabled={!joinCode.trim()}>
          Join Room <ArrowRight className="h-4 w-4" />
        </Button>
      </form>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr] lg:items-start">
        {/* Create Room Form */}
        <form onSubmit={handleCreate} className="ft-card p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="text-lg font-bold text-[var(--ft-ink)] flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--ft-brand)]" />
              Create a Squad Room
            </h2>
            <p className="text-xs text-[var(--ft-ink-muted)] mt-0.5">
              You&apos;ll get a scannable QR code and shareable link for friends and family.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="room-name">Room Name</Label>
              <Input
                id="room-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Riya's Sangeet"
                required
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="room-occasion">Event Occasion</Label>
              <SelectNative
                id="room-occasion"
                value={occasion}
                onChange={(e) => setOccasion(e.target.value as Occasion)}
                className="mt-1"
              >
                {(["ETHNIC", "PARTY", "CASUAL", "OFFICE"] as Occasion[]).map((occ) => (
                  <option key={occ} value={occ}>{OCCASION_LABELS[occ]}</option>
                ))}
              </SelectNative>
            </div>
          </div>

          {/* Palette Presets */}
          <div className="space-y-2">
            <Label className="block">Room Colour Palette (up to 4)</Label>
            <div className="flex flex-wrap gap-1.5">
              {WEDDING_PALETTE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setPalette([...preset.colors])}
                  className="rounded-lg border border-[var(--ft-border-strong)] bg-[var(--ft-bg)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--ft-ink)] hover:border-[var(--ft-brand)] cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {(Object.entries(COLOR_FAMILY_LABELS) as Array<[ColorFamily, string]>).map(([cf, label]) => {
                const active = palette.includes(cf);
                return (
                  <button
                    key={cf}
                    type="button"
                    aria-pressed={active}
                    onClick={() => togglePaletteColor(cf)}
                    className={`min-h-8 rounded-full border px-3 py-1 text-xs font-medium cursor-pointer transition-colors ${
                      active
                        ? "border-[var(--ft-brand)] bg-[var(--ft-brand)] text-white"
                        : "border-[var(--ft-border-strong)] bg-white text-[var(--ft-ink-muted)] hover:text-[var(--ft-ink)]"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Host profile */}
          <div className="border-t border-[var(--ft-border)] pt-4 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--ft-ink)]">
              Your Host Profile
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label htmlFor="host-name">Your Name</Label>
                <Input
                  id="host-name"
                  value={hostName}
                  onChange={(e) => setHostName(e.target.value)}
                  placeholder="e.g. Riya"
                  required
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="host-role">Role</Label>
                <Input
                  id="host-role"
                  value={hostRole}
                  onChange={(e) => setHostRole(e.target.value)}
                  placeholder="Host, Bride, Sister..."
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="host-audience">Section</Label>
                <SelectNative
                  id="host-audience"
                  value={audience}
                  onChange={(e) => {
                    const next = e.target.value as Audience;
                    setAudience(next);
                    setSizeLabel(SIZE_SUGGESTIONS[next][1] ?? "M");
                  }}
                  className="mt-1"
                >
                  {SHOPPABLE_AUDIENCES.map((a) => (
                    <option key={a} value={a}>{AUDIENCE_LABELS[a]}</option>
                  ))}
                </SelectNative>
              </div>
              <div>
                <Label htmlFor="host-budget">Your Budget (₹)</Label>
                <Input
                  id="host-budget"
                  type="number"
                  min={500}
                  max={50000}
                  step={500}
                  value={budgetRupees}
                  onChange={(e) => setBudgetRupees(e.target.value)}
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="host-size" className="flex items-center gap-1">
                  <Lock className="h-3 w-3 text-[var(--ft-ink-subtle)]" /> Private Size
                </Label>
                <SelectNative
                  id="host-size"
                  value={sizeLabel}
                  onChange={(e) => setSizeLabel(e.target.value)}
                  className="mt-1"
                >
                  {SIZE_SUGGESTIONS[audience].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </SelectNative>
              </div>
              <div>
                <Label htmlFor="host-fit">Preferred Fit</Label>
                <SelectNative
                  id="host-fit"
                  value={preferredFit}
                  onChange={(e) => setPreferredFit(e.target.value as PreferredFit)}
                  className="mt-1"
                >
                  {(["SLIM", "REGULAR", "RELAXED"] as PreferredFit[]).map((f) => (
                    <option key={f} value={f}>{PREFERRED_FIT_LABELS[f]}</option>
                  ))}
                </SelectNative>
              </div>
            </div>
            <p className="text-[11px] text-[var(--ft-ink-subtle)]">
              Your size and fit preferences stay strictly private to your device and are never shown to other squad members.
            </p>
          </div>

          <Button type="submit" size="lg" className="w-full" disabled={creating}>
            {creating ? "Creating Room..." : "Create Room & Get QR Invite"}
          </Button>
        </form>

        {/* Recent Rooms */}
        <section className="ft-card p-5 space-y-4">
          <h2 className="text-base font-bold text-[var(--ft-ink)]">Your Recent Rooms</h2>
          {initialRooms.length === 0 ? (
            <p className="text-xs text-[var(--ft-ink-muted)]">
              You haven&apos;t joined or created a Squad Room yet.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {initialRooms.map((r) => (
                <li key={r.id}>
                  <Link
                    href={`/squad/${r.inviteCode}`}
                    className="block rounded-xl border border-[var(--ft-border)] bg-[var(--ft-bg)] p-3.5 hover:border-[var(--ft-brand)] transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[var(--ft-ink)]">{r.name}</p>
                        <p className="text-xs text-[var(--ft-ink-muted)]">
                          Code: <strong>{r.inviteCode}</strong> · {r.participantCount} joined
                        </p>
                      </div>
                      <Badge tone={r.status === "STYLED" ? "success" : "neutral"}>
                        {r.status === "STYLED"
                          ? r.harmonyScore != null
                            ? `Harmony ${r.harmonyScore}`
                            : "Styled"
                          : "Lobby"}
                      </Badge>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
