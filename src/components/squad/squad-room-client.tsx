"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Lock,
  QrCode,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Users,
} from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { formatINR } from "@/lib/currency";
import {
  AUDIENCE_LABELS,
  COLOR_FAMILY_LABELS,
  OCCASION_LABELS,
  PREFERRED_FIT_LABELS,
  SHOPPABLE_AUDIENCES,
  isAudienceCompatible,
} from "@/lib/constants";
import type {
  Audience,
  OutfitSlot,
  PreferredFit,
  ProductSummaryDTO,
} from "@/types";
import type {
  SquadParticipantView,
  SquadRoomDTO,
} from "@/server/services/squad.service";
import { ProductImage } from "@/components/product-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input, Label, SelectNative } from "@/components/ui/fields";
import { useToast } from "@/components/providers";

interface SquadRoomClientProps {
  initialRoom: SquadRoomDTO;
  catalog: ProductSummaryDTO[];
}

const SIZE_OPTIONS: Record<Audience, string[]> = {
  MEN: ["S", "M", "L", "XL"],
  WOMEN: ["XS", "S", "M", "L", "XL"],
  KIDS: ["4Y", "6Y", "8Y", "10Y", "12Y"],
  UNISEX: ["S", "M", "L", "XL"],
};

const SLOT_LABELS: Record<OutfitSlot, string> = {
  TOP: "Top",
  BOTTOM: "Bottom",
  THIRD: "Footwear / Accessory",
};

export function SquadRoomClient({ initialRoom, catalog }: SquadRoomClientProps) {
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const roomQuery = useQuery({
    queryKey: ["squad-room", initialRoom.inviteCode],
    queryFn: () => apiRequest<SquadRoomDTO>(`/api/squad/${initialRoom.inviteCode}`),
    initialData: initialRoom,
    refetchInterval: 4000, // Live polling every 4 seconds across devices
    staleTime: 0,
  });

  const room = roomQuery.data;
  const me = room.participants.find((p) => p.isMe) ?? null;

  const [qrOpen, setQrOpen] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [styling, setStyling] = React.useState(false);
  const [joining, setJoining] = React.useState(false);
  const [addingCart, setAddingCart] = React.useState(false);
  const [editingMyProfile, setEditingMyProfile] = React.useState(false);
  const [swapTarget, setSwapTarget] = React.useState<{
    slot: OutfitSlot;
    participant: SquadParticipantView;
  } | null>(null);
  const [swappingId, setSwappingId] = React.useState<string | null>(null);

  // Join / edit form state
  const [displayName, setDisplayName] = React.useState(me?.displayName ?? "");
  const [roleLabel, setRoleLabel] = React.useState(me?.roleLabel ?? "Friend");
  const [audience, setAudience] = React.useState<Audience>(me?.audience ?? "MEN");
  const [budgetRupees, setBudgetRupees] = React.useState(
    me ? String(Math.round(me.budgetPaise / 100)) : "5000",
  );
  const [preferredFit, setPreferredFit] = React.useState<PreferredFit>(
    me?.myFit?.preferredFit ?? "REGULAR",
  );
  const [sizeLabel, setSizeLabel] = React.useState(me?.myFit?.sizeLabel ?? "M");
  const [usualShoeSize, setUsualShoeSize] = React.useState(
    me?.myFit?.usualShoeSize != null ? String(me.myFit.usualShoeSize) : "",
  );

  const copyInviteLink = async () => {
    try {
      await navigator.clipboard.writeText(room.inviteUrl);
      setCopied(true);
      notify({ title: "Invite link copied", description: room.inviteUrl, tone: "success" });
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Share this Squad Room invite link:", room.inviteUrl);
    }
  };

  const handleJoinOrSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      notify({ title: "Enter your name", tone: "error" });
      return;
    }
    setJoining(true);
    try {
      const updated = await apiRequest<SquadRoomDTO>(`/api/squad/${room.inviteCode}/join`, {
        method: "POST",
        body: JSON.stringify({
          displayName: displayName.trim(),
          roleLabel: roleLabel.trim() || "Member",
          audience,
          budgetPaise: Math.max(50_000, Math.round((Number(budgetRupees) || 5000) * 100)),
          preferredFit,
          sizeLabel: sizeLabel || null,
          usualShoeSize: usualShoeSize.trim() ? Number(usualShoeSize) : null,
        }),
      });
      queryClient.setQueryData(["squad-room", room.inviteCode], updated);
      setEditingMyProfile(false);
      notify({
        title: me ? "Preferences updated" : "Joined Squad Room!",
        description: "Your size remains private to your device.",
        tone: "success",
      });
    } catch (err) {
      notify({
        title: "Could not join room",
        description: err instanceof Error ? err.message : "Please try again.",
        tone: "error",
      });
    } finally {
      setJoining(false);
    }
  };

  const handleStyleEveryone = async () => {
    setStyling(true);
    try {
      const updated = await apiRequest<SquadRoomDTO>(`/api/squad/${room.inviteCode}/style`, {
        method: "POST",
      });
      queryClient.setQueryData(["squad-room", room.inviteCode], updated);
      notify({
        title: "Squad styled!",
        description: `Group Harmony Score: ${updated.harmony.overallScore}/100 (${updated.harmony.label})`,
        tone: "success",
      });
    } catch (err) {
      notify({
        title: "Could not style squad",
        description: err instanceof Error ? err.message : "Please try again.",
        tone: "error",
      });
    } finally {
      setStyling(false);
    }
  };

  const handleSwap = async (product: ProductSummaryDTO) => {
    if (!swapTarget) return;
    setSwappingId(product.id);
    try {
      const updated = await apiRequest<SquadRoomDTO>(`/api/squad/${room.inviteCode}/swap`, {
        method: "PATCH",
        body: JSON.stringify({
          slot: swapTarget.slot,
          productId: product.id,
        }),
      });
      queryClient.setQueryData(["squad-room", room.inviteCode], updated);
      setSwapTarget(null);
      notify({
        title: "Outfit updated",
        description: `Harmony Score recalculated: ${updated.harmony.overallScore}/100`,
        tone: "success",
      });
    } catch (err) {
      notify({
        title: "Could not swap item",
        description: err instanceof Error ? err.message : "Please try again.",
        tone: "error",
      });
    } finally {
      setSwappingId(null);
    }
  };

  const handleAddMyOutfitToCart = async () => {
    setAddingCart(true);
    try {
      await apiRequest(`/api/squad/${room.inviteCode}/cart`, { method: "POST" });
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      await queryClient.invalidateQueries({ queryKey: ["cart"] });
      notify({
        title: "Added your outfit to your cart!",
        description: "Other participants' items were not touched.",
        tone: "success",
      });
    } catch (err) {
      notify({
        title: "Could not add outfit to cart",
        description: err instanceof Error ? err.message : "Please try again.",
        tone: "error",
      });
    } finally {
      setAddingCart(false);
    }
  };

  const swapCandidates = React.useMemo(() => {
    if (!swapTarget) return [];
    return catalog.filter((p) => {
      if (!p.isActive || !p.inStock) return false;
      if (!isAudienceCompatible(p.audience, swapTarget.participant.audience)) return false;
      if (swapTarget.slot === "TOP") return p.category === "TOP";
      if (swapTarget.slot === "BOTTOM") return p.category === "BOTTOM";
      return p.category === "FOOTWEAR" || p.category === "ACCESSORY";
    });
  }, [swapTarget, catalog]);

  const showJoinForm = !me || editingMyProfile;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/squad"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--ft-ink-muted)] hover:text-[var(--ft-brand)]"
        >
          <ArrowLeft className="h-4 w-4" />
          All Squad Rooms
        </Link>
        <div className="flex items-center gap-2 text-xs text-[var(--ft-ink-subtle)]">
          <span className="inline-flex h-2 w-2 rounded-full bg-[var(--ft-success)] animate-pulse" />
          Live sync (4s) · v{room.version}
        </div>
      </div>

      {/* Room Header */}
      <section className="ft-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="brand">{OCCASION_LABELS[room.occasion]}</Badge>
              <Badge tone={room.status === "STYLED" ? "success" : "neutral"}>
                {room.status === "STYLED" ? "Styled" : "Live Lobby"}
              </Badge>
              <span className="text-xs font-mono font-bold tracking-widest text-[var(--ft-ink)] bg-[var(--ft-bg)] border border-[var(--ft-border)] rounded px-2 py-0.5">
                {room.inviteCode}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ft-ink)]">
              {room.name}
            </h1>
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-xs text-[var(--ft-ink-muted)] mr-1">Palette:</span>
              {room.palette.map((cf) => (
                <Badge key={cf} tone="neutral">{COLOR_FAMILY_LABELS[cf]}</Badge>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setQrOpen(true)}>
              <QrCode className="h-4 w-4" />
              QR Invite
            </Button>
            <Button variant="outline" size="sm" onClick={copyInviteLink}>
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? "Copied" : "Copy Link"}
            </Button>
            {room.isHost ? (
              <Button size="sm" onClick={handleStyleEveryone} disabled={styling || room.participants.length === 0}>
                {styling ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {room.status === "STYLED" ? "Re-Style Everyone" : "Style Everyone"}
              </Button>
            ) : null}
          </div>
        </div>
      </section>

      {/* Join / Edit My Info */}
      {showJoinForm ? (
        <form onSubmit={handleJoinOrSave} className="ft-card p-5 space-y-4 border-[var(--ft-brand)]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[var(--ft-ink)]">
                {me ? "Update Your Preferences" : `Join ${room.name}`}
              </h2>
              <p className="text-xs text-[var(--ft-ink-muted)]">
                Your size and measurements stay strictly private to your device.
              </p>
            </div>
            {me ? (
              <Button type="button" variant="ghost" size="sm" onClick={() => setEditingMyProfile(false)}>
                Cancel
              </Button>
            ) : null}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <Label htmlFor="join-name">Your Name</Label>
              <Input
                id="join-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Aarav"
                required
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="join-role">Role</Label>
              <Input
                id="join-role"
                value={roleLabel}
                onChange={(e) => setRoleLabel(e.target.value)}
                placeholder="Dad, Sister, Kid, Friend..."
                required
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="join-audience">Section</Label>
              <SelectNative
                id="join-audience"
                value={audience}
                onChange={(e) => {
                  const next = e.target.value as Audience;
                  setAudience(next);
                  setSizeLabel(SIZE_OPTIONS[next][1] ?? "M");
                }}
                className="mt-1"
              >
                {SHOPPABLE_AUDIENCES.map((a) => (
                  <option key={a} value={a}>{AUDIENCE_LABELS[a]}</option>
                ))}
              </SelectNative>
            </div>
            <div>
              <Label htmlFor="join-budget">Budget (₹)</Label>
              <Input
                id="join-budget"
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
              <Label htmlFor="join-size" className="flex items-center gap-1">
                <Lock className="h-3 w-3 text-[var(--ft-ink-subtle)]" /> Private Size
              </Label>
              <SelectNative
                id="join-size"
                value={sizeLabel}
                onChange={(e) => setSizeLabel(e.target.value)}
                className="mt-1"
              >
                {SIZE_OPTIONS[audience].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </SelectNative>
            </div>
            <div>
              <Label htmlFor="join-shoe" className="flex items-center gap-1">
                <Lock className="h-3 w-3 text-[var(--ft-ink-subtle)]" /> Shoe Size (UK, optional)
              </Label>
              <Input
                id="join-shoe"
                type="number"
                step="0.5"
                min={1}
                max={14}
                placeholder={audience === "KIDS" ? "1–5" : "e.g. 8"}
                value={usualShoeSize}
                onChange={(e) => setUsualShoeSize(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="join-fit">Preferred Fit</Label>
              <SelectNative
                id="join-fit"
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

          <Button type="submit" size="lg" disabled={joining}>
            {joining ? "Saving..." : me ? "Save My Preferences" : "Join Squad Lobby"}
          </Button>
        </form>
      ) : null}

      {/* Group Harmony Score */}
      <section className="grid gap-6 lg:grid-cols-[0.85fr_1.15fr] lg:items-start">
        <div className="ft-card p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--ft-ink-subtle)]">
                Group Harmony Score
              </p>
              <p className="mt-1 text-4xl font-bold text-[var(--ft-brand)]">
                {room.harmony.overallScore}
                <span className="text-lg font-medium text-[var(--ft-ink-subtle)]">/100</span>
              </p>
              <p className="text-sm font-semibold text-[var(--ft-ink)]">{room.harmony.label}</p>
            </div>
            <Badge tone={room.harmony.overallScore >= 75 ? "success" : room.harmony.overallScore > 0 ? "warning" : "neutral"}>
              Rule-Based
            </Badge>
          </div>

          <div className="space-y-2.5 text-xs">
            {[
              { label: "Palette Alignment", value: room.harmony.breakdown.paletteAlignment, max: 35 },
              { label: "Colour Coordination", value: room.harmony.breakdown.colorCoordination, max: 25 },
              { label: "Outfit Completeness", value: room.harmony.breakdown.completeness, max: 20 },
              { label: "Variety & Clash-Free", value: room.harmony.breakdown.varietyAndClashFree, max: 20 },
            ].map((bar) => (
              <div key={bar.label} className="space-y-1">
                <div className="flex justify-between">
                  <span className="text-[var(--ft-ink-muted)]">{bar.label}</span>
                  <span className="font-semibold text-[var(--ft-ink)]">
                    {bar.value}/{bar.max}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--ft-surface-muted)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--ft-brand)] transition-all duration-300"
                    style={{ width: `${(bar.value / bar.max) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {room.harmony.suggestions.length > 0 ? (
            <div className="rounded-lg border border-[var(--ft-border)] bg-[var(--ft-bg)] p-3 space-y-1 text-xs">
              <p className="font-semibold text-[var(--ft-ink)]">Actionable Tips</p>
              {room.harmony.suggestions.map((s, idx) => (
                <p key={idx} className="text-[var(--ft-ink-muted)]">• {s}</p>
              ))}
            </div>
          ) : null}

          <p className="text-[11px] text-[var(--ft-ink-subtle)] leading-relaxed">
            {room.harmony.methodologyNote}
          </p>
        </div>

        {/* Live Lobby */}
        <div className="ft-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[var(--ft-ink)] flex items-center gap-2">
              <Users className="h-4 w-4 text-[var(--ft-brand)]" />
              Squad Lobby ({room.participants.length})
            </h2>
            {me && !editingMyProfile ? (
              <Button variant="outline" size="sm" onClick={() => setEditingMyProfile(true)}>
                Edit My Info
              </Button>
            ) : null}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {room.participants.map((p) => {
              const indScore = room.harmony.individualScores.find((s) => s.participantId === p.id);
              return (
                <div
                  key={p.id}
                  className={`rounded-xl border p-3 text-xs flex items-center justify-between gap-2 ${
                    p.isMe ? "border-[var(--ft-brand)] bg-[var(--ft-brand-soft)]/30" : "border-[var(--ft-border)] bg-[var(--ft-bg)]"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-[var(--ft-ink)] truncate">{p.displayName}</span>
                      {p.isHost ? <Badge tone="brand">Host</Badge> : null}
                      {p.isMe ? <Badge tone="neutral">You</Badge> : null}
                    </div>
                    <p className="text-[var(--ft-ink-muted)] truncate">
                      {p.roleLabel} · {AUDIENCE_LABELS[p.audience]} · {formatINR(p.budgetPaise)}
                    </p>
                    <p className="text-[10px] text-[var(--ft-ink-subtle)] mt-0.5 flex items-center gap-1">
                      <Lock className="h-2.5 w-2.5" />
                      {p.isMe
                        ? `Your size: ${p.myFit?.sizeLabel ?? "Auto"}`
                        : p.hasFitInfo
                          ? "Fit info saved (private)"
                          : "Fit info pending"}
                    </p>
                  </div>
                  {indScore && indScore.totalItems > 0 ? (
                    <Badge tone={indScore.score >= 75 ? "success" : "warning"}>
                      {indScore.score}
                    </Badge>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Group Outfits */}
      <section className="space-y-4">
        <h2 className="text-lg font-bold text-[var(--ft-ink)]">Coordinated Outfits</h2>
        {room.participants.every((p) => p.items.length === 0) ? (
          <div className="ft-card p-6 text-center space-y-2">
            <p className="text-sm font-semibold text-[var(--ft-ink)]">
              Waiting for the host to style everyone
            </p>
            <p className="text-xs text-[var(--ft-ink-muted)]">
              Once everyone joins via the QR code, the host can click <strong>Style Everyone</strong> to generate coordinated wedding looks.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {room.participants.map((p) => {
              const indScore = room.harmony.individualScores.find((s) => s.participantId === p.id);
              return (
                <article key={p.id} className="ft-card p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-base font-bold text-[var(--ft-ink)]">{p.displayName}</h3>
                        <Badge tone="neutral">{p.roleLabel}</Badge>
                        <Badge tone="brand">{AUDIENCE_LABELS[p.audience]}</Badge>
                        {p.isMe ? <Badge tone="success">You</Badge> : null}
                      </div>
                      <p className="text-xs text-[var(--ft-ink-muted)] mt-0.5">
                        Total {formatINR(p.totalPricePaise)} / Budget {formatINR(p.budgetPaise)}
                        {!p.withinBudget ? " · Over budget" : ""}
                      </p>
                    </div>
                    {indScore ? (
                      <Badge tone={indScore.score >= 75 ? "success" : "warning"}>
                        Fit/Sync {indScore.score}/100
                      </Badge>
                    ) : null}
                  </div>

                  {p.items.length === 0 ? (
                    <p className="text-xs text-[var(--ft-ink-muted)]">No outfit assigned yet.</p>
                  ) : (
                    <div className="grid grid-cols-3 gap-2.5">
                      {p.items.map((item) => (
                        <div key={item.slot} className="space-y-1.5">
                          <Link href={`/products/${item.productSlug}`} className="block">
                            <ProductImage
                              src={item.image}
                              alt={item.imageAlt}
                              className="aspect-[4/5] w-full rounded-lg border border-[var(--ft-border)]"
                            />
                          </Link>
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--ft-ink-subtle)]">
                            {SLOT_LABELS[item.slot]}
                          </p>
                          <p className="text-xs font-semibold text-[var(--ft-ink)] line-clamp-2 leading-tight">
                            {item.productName}
                          </p>
                          <p className="text-[11px] text-[var(--ft-ink-muted)]">
                            {item.primaryColor} · {formatINR(item.pricePaise)}
                          </p>
                          {p.isMe && item.mySizeLabel ? (
                            <p className="text-[10px] font-semibold text-[var(--ft-brand)] flex items-center gap-1">
                              <Lock className="h-2.5 w-2.5" />
                              Size: {item.mySizeLabel === "ONE_SIZE" ? "One Size" : item.mySizeLabel}
                            </p>
                          ) : null}
                          {p.isMe ? (
                            <Button
                              variant="outline"
                              size="sm"
                              className="w-full h-8 text-[11px]"
                              onClick={() => setSwapTarget({ slot: item.slot, participant: p })}
                            >
                              Swap
                            </Button>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  )}

                  {indScore && indScore.issues.length > 0 ? (
                    <div className="rounded-lg bg-[var(--ft-warning-soft)] border border-[#fed7aa] p-2.5 text-[11px] text-[var(--ft-warning)] flex items-start gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span>{indScore.issues[0]}</span>
                    </div>
                  ) : null}

                  {p.isMe && p.items.length > 0 ? (
                    <Button
                      className="w-full"
                      onClick={handleAddMyOutfitToCart}
                      disabled={addingCart}
                    >
                      <ShoppingBag className="h-4 w-4" />
                      {addingCart ? "Adding..." : "Add My Outfit to My Cart"}
                    </Button>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* QR Invite Dialog */}
      <Dialog open={qrOpen} onOpenChange={setQrOpen}>
        <DialogContent title={`Invite to ${room.name}`} description="Scan with any phone camera to join live.">
          <div className="flex flex-col items-center gap-4 py-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={room.qrDataUrl}
              alt={`QR code to join ${room.name}`}
              className="h-56 w-56 rounded-xl border border-[var(--ft-border)] bg-white p-2"
            />
            <div className="text-center">
              <p className="text-xs text-[var(--ft-ink-muted)]">Invite Code</p>
              <p className="text-2xl font-mono font-bold tracking-widest text-[var(--ft-ink)]">
                {room.inviteCode}
              </p>
            </div>
            <Button onClick={copyInviteLink} className="w-full">
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? "Link Copied!" : "Copy Invite Link"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Swap Product Dialog */}
      <Dialog open={Boolean(swapTarget)} onOpenChange={(o) => !o && setSwapTarget(null)}>
        <DialogContent
          title={`Swap ${swapTarget ? SLOT_LABELS[swapTarget.slot] : "Item"}`}
          description="Harmony Score recalculates immediately for everyone in the room."
        >
          <div className="max-h-[60vh] overflow-y-auto grid grid-cols-2 gap-3 pt-2">
            {swapCandidates.map((prod) => (
              <div key={prod.id} className="rounded-xl border border-[var(--ft-border)] p-2.5 space-y-2">
                <ProductImage
                  src={prod.images[0]}
                  alt={prod.imageAlt}
                  className="aspect-[4/5] w-full rounded-lg"
                />
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-[var(--ft-ink)] line-clamp-2 leading-tight">
                    {prod.name}
                  </p>
                  <p className="text-[11px] text-[var(--ft-ink-muted)]">
                    {prod.primaryColor} · {formatINR(prod.pricePaise)}
                  </p>
                </div>
                <Button
                  size="sm"
                  className="w-full"
                  disabled={swappingId === prod.id}
                  onClick={() => handleSwap(prod)}
                >
                  {swappingId === prod.id ? "Swapping..." : "Choose"}
                </Button>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
