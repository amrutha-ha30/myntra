"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bookmark, BookmarkCheck, Layers } from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { saveOutfitDraft } from "@/lib/draft-storage";
import { formatINR } from "@/lib/currency";
import { AUDIENCE_LABELS, OCCASION_LABELS, PATTERN_LABELS, FORMALITY_LABELS } from "@/lib/constants";
import type { OutfitSlot, SharedOutfitDTO } from "@/types";
import { ProductImage } from "@/components/product-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/providers";

interface SharedLookClientProps {
  outfit: SharedOutfitDTO;
  shareToken: string;
  isAuthenticated: boolean;
}

export function SharedLookClient({
  outfit,
  shareToken,
  isAuthenticated,
}: SharedLookClientProps) {
  const router = useRouter();
  const { notify } = useToast();
  const [saved, setSaved] = React.useState(outfit.isSavedByMe);
  const [busy, setBusy] = React.useState(false);

  const handleCustomize = () => {
    const items: Record<OutfitSlot, { productId: string; selectedVariantId: null; isLocked: false } | null> = {
      TOP: null,
      BOTTOM: null,
      THIRD: null,
    };
    for (const item of outfit.items) {
      items[item.slot] = {
        productId: item.product.id,
        selectedVariantId: null,
        isLocked: false,
      };
    }

    // Creates a local personal draft — never modifies the original owner's outfit!
    saveOutfitDraft({
      version: 1,
      audience: outfit.audience,
      occasion: outfit.occasion,
      budgetPaise: outfit.budgetPaise,
      thirdSlotType: outfit.thirdSlotType,
      title: `${outfit.title} (Copy)`,
      items,
      sourceOutfitId: outfit.id,
      updatedAt: new Date().toISOString(),
    });

    notify({
      title: "Draft created in your Builder",
      description: "Choose your own sizes and customize freely without affecting the original look.",
      tone: "success",
    });
    router.push("/builder");
  };

  const handleToggleBookmark = async () => {
    if (!isAuthenticated) {
      router.push(`/sign-in?next=${encodeURIComponent(`/looks/${shareToken}`)}`);
      return;
    }
    setBusy(true);
    try {
      if (saved) {
        await apiRequest(`/api/outfits/${outfit.id}/save`, { method: "DELETE" });
        setSaved(false);
        notify({ title: "Removed from My Looks", tone: "info" });
      } else {
        await apiRequest(`/api/outfits/${outfit.id}/save`, { method: "POST" });
        setSaved(true);
        notify({ title: "Bookmarked to My Looks", tone: "success" });
      }
    } catch (err) {
      notify({
        title: "Could not update bookmark",
        description: err instanceof Error ? err.message : "Please try again.",
        tone: "error",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="ft-card p-6 space-y-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="brand">Public Shared Look</Badge>
              <Badge tone="brand">{AUDIENCE_LABELS[outfit.audience]}</Badge>
              <Badge tone="neutral">{OCCASION_LABELS[outfit.occasion]}</Badge>
            </div>
            <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ft-ink)]">
              {outfit.title}
            </h1>
            <p className="mt-1 text-xs text-[var(--ft-ink-muted)]">
              Read-only view. Personal details and the owner&rsquo;s selected sizes are kept private — pick your own sizes when customizing.
            </p>
          </div>
          <div className="sm:text-right">
            <p className="text-xs text-[var(--ft-ink-subtle)]">Current combined total</p>
            <p className="text-2xl font-bold text-[var(--ft-ink)]">
              {formatINR(outfit.totalPricePaise)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button size="lg" onClick={handleCustomize}>
            <Layers className="h-4 w-4" />
            Customize this look
          </Button>
          {!outfit.isOwner ? (
            <Button
              size="lg"
              variant={saved ? "subtle" : "outline"}
              disabled={busy}
              onClick={handleToggleBookmark}
            >
              {saved ? (
                <>
                  <BookmarkCheck className="h-4 w-4" /> Bookmarked
                </>
              ) : (
                <>
                  <Bookmark className="h-4 w-4" /> Bookmark Look
                </>
              )}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {outfit.items.map((item) => (
          <article key={item.slot} className="ft-card overflow-hidden flex flex-col">
            <Link href={`/products/${item.product.slug}`}>
              <ProductImage
                src={item.product.images[0]}
                alt={item.product.imageAlt}
                className="aspect-[5/6]"
              />
            </Link>
            <div className="p-4 flex flex-1 flex-col">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ft-brand)]">
                {item.slot === "THIRD" ? outfit.thirdSlotType : item.slot}
              </p>
              <p className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--ft-ink-subtle)]">
                {item.product.brand}
              </p>
              <Link
                href={`/products/${item.product.slug}`}
                className="mt-0.5 text-sm font-bold text-[var(--ft-ink)] hover:text-[var(--ft-brand)]"
              >
                {item.product.name}
              </Link>
              <p className="mt-1 text-base font-bold text-[var(--ft-ink)]">
                {formatINR(item.product.pricePaise)}
              </p>
              <p className="mt-2 text-xs text-[var(--ft-ink-muted)]">
                {item.product.primaryColor} · {PATTERN_LABELS[item.product.pattern]} ·{" "}
                {FORMALITY_LABELS[item.product.formality]}
              </p>
              <p className="mt-1 text-xs text-[var(--ft-ink-muted)]">
                {item.product.inStock
                  ? `In stock: ${item.product.availableSizes.map((s) => (s === "ONE_SIZE" ? "One Size" : s)).join(", ")}`
                  : "Currently out of stock"}
              </p>
              <div className="mt-auto pt-3">
                <Button variant="outline" size="sm" className="w-full" asChild>
                  <Link href={`/products/${item.product.slug}`}>Inspect &amp; check fit</Link>
                </Button>
              </div>
            </div>
          </article>
        ))}
      </div>

      {outfit.styleNotes.length > 0 ? (
        <section className="ft-card p-5 space-y-2">
          <h2 className="text-sm font-bold text-[var(--ft-ink)]">Styling notes</h2>
          <ul className="list-disc pl-5 space-y-1 text-sm text-[var(--ft-ink-muted)]">
            {outfit.styleNotes.map((note, idx) => (
              <li key={idx}>{note}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
