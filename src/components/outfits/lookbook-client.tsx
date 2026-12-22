"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookmarkMinus,
  Check,
  Copy,
  ExternalLink,
  Layers,
  Pencil,
  Share2,
  Trash2,
} from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { formatINR } from "@/lib/currency";
import { AUDIENCE_LABELS, OCCASION_LABELS } from "@/lib/constants";
import type { OutfitDTO } from "@/types";
import { ProductImage } from "@/components/product-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorBanner } from "@/components/empty-state";
import { useToast } from "@/components/providers";

interface LookbookClientProps {
  initialData: { created: OutfitDTO[]; bookmarked: OutfitDTO[] };
}

export function LookbookClient({ initialData }: LookbookClientProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const outfitsQuery = useQuery({
    queryKey: ["outfits"],
    queryFn: () => apiRequest<{ created: OutfitDTO[]; bookmarked: OutfitDTO[] }>("/api/outfits"),
    initialData,
  });

  const copyShareUrl = async (outfitId: string, shareToken: string) => {
    const url = `${window.location.origin}/looks/${shareToken}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(outfitId);
      notify({ title: "Share link copied", description: url, tone: "success" });
      window.setTimeout(() => setCopiedId(null), 2500);
    } catch {
      // Fallback when clipboard permission is unavailable
      window.prompt("Copy this public outfit link:", url);
    }
  };

  const toggleSharing = async (outfit: OutfitDTO) => {
    setBusyId(outfit.id);
    try {
      if (outfit.sharingEnabled) {
        await apiRequest(`/api/outfits/${outfit.id}/share`, { method: "DELETE" });
        notify({
          title: "Sharing disabled",
          description: "The previous share link is now revoked.",
          tone: "info",
        });
      } else {
        const res = await apiRequest<{ sharingEnabled: true; shareToken: string }>(
          `/api/outfits/${outfit.id}/share`,
          { method: "POST" },
        );
        notify({
          title: "Sharing enabled",
          description: "Your public read-only link is ready to copy.",
          tone: "success",
        });
        await copyShareUrl(outfit.id, res.shareToken);
      }
      await queryClient.invalidateQueries({ queryKey: ["outfits"] });
    } catch (err) {
      notify({
        title: "Could not update sharing",
        description: err instanceof Error ? err.message : "Please try again.",
        tone: "error",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (outfit: OutfitDTO) => {
    if (!window.confirm(`Delete "${outfit.title}"? This also disables any shared link.`)) return;
    setBusyId(outfit.id);
    try {
      await apiRequest(`/api/outfits/${outfit.id}`, { method: "DELETE" });
      await queryClient.invalidateQueries({ queryKey: ["outfits"] });
      notify({ title: "Outfit deleted", tone: "info" });
    } catch (err) {
      notify({
        title: "Could not delete outfit",
        description: err instanceof Error ? err.message : "Please try again.",
        tone: "error",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveBookmark = async (outfit: OutfitDTO) => {
    setBusyId(outfit.id);
    try {
      await apiRequest(`/api/outfits/${outfit.id}/save`, { method: "DELETE" });
      await queryClient.invalidateQueries({ queryKey: ["outfits"] });
      notify({ title: "Bookmark removed", tone: "info" });
    } catch (err) {
      notify({
        title: "Could not remove bookmark",
        description: err instanceof Error ? err.message : "Please try again.",
        tone: "error",
      });
    } finally {
      setBusyId(null);
    }
  };

  const { created, bookmarked } = outfitsQuery.data;

  const renderCard = (outfit: OutfitDTO, kind: "created" | "bookmarked") => (
    <article key={`${kind}-${outfit.id}`} className="ft-card overflow-hidden flex flex-col">
      <div className="grid grid-cols-3 gap-px bg-[var(--ft-border)]">
        {outfit.items.map((item) => (
          <ProductImage
            key={item.id}
            src={item.product.images[0]}
            alt={item.product.imageAlt}
            className="aspect-[4/5]"
          />
        ))}
      </div>

      <div className="p-4 flex flex-1 flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="brand">{AUDIENCE_LABELS[outfit.audience]}</Badge>
              <Badge tone="neutral">{OCCASION_LABELS[outfit.occasion]}</Badge>
              {outfit.sharingEnabled ? <Badge tone="success">Shared</Badge> : null}
              <span className="text-[11px] text-[var(--ft-ink-subtle)]">
                {outfit.saveCount} save{outfit.saveCount === 1 ? "" : "s"}
              </span>
            </div>
            <h3 className="mt-1.5 text-sm font-bold text-[var(--ft-ink)] truncate">
              {outfit.title}
            </h3>
          </div>
          <p className="text-sm font-bold text-[var(--ft-ink)] shrink-0">
            {formatINR(outfit.totalPricePaise)}
          </p>
        </div>

        <ul className="space-y-1 text-xs text-[var(--ft-ink-muted)]">
          {outfit.items.map((i) => (
            <li key={i.id} className="flex justify-between gap-2">
              <span className="truncate">{i.product.name}</span>
              <span className="shrink-0 font-medium text-[var(--ft-ink)]">
                {formatINR(i.product.pricePaise)}
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-auto pt-2 flex flex-wrap gap-2">
          {kind === "created" ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => router.push(`/builder?outfitId=${outfit.id}`)}
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </Button>
              <Button
                variant={outfit.sharingEnabled ? "subtle" : "outline"}
                size="sm"
                disabled={busyId === outfit.id}
                onClick={() => toggleSharing(outfit)}
              >
                <Share2 className="h-3.5 w-3.5" />
                {outfit.sharingEnabled ? "Disable share" : "Share"}
              </Button>
              {outfit.sharingEnabled && outfit.shareToken ? (
                <>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => copyShareUrl(outfit.id, outfit.shareToken!)}
                  >
                    {copiedId === outfit.id ? (
                      <Check className="h-3.5 w-3.5 text-[var(--ft-success)]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedId === outfit.id ? "Copied" : "Copy link"}
                  </Button>
                  <Button variant="ghost" size="sm" asChild>
                    <Link href={`/looks/${outfit.shareToken}`}>
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open
                    </Link>
                  </Button>
                </>
              ) : null}
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Delete ${outfit.title}`}
                title={`Delete ${outfit.title}`}
                disabled={busyId === outfit.id}
                onClick={() => handleDelete(outfit)}
                className="text-[var(--ft-danger)] hover:bg-[var(--ft-danger-soft)] ml-auto min-h-9 min-w-9"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </>
          ) : (
            <>
              {outfit.shareToken ? (
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/looks/${outfit.shareToken}`}>
                    <ExternalLink className="h-3.5 w-3.5" />
                    View shared look
                  </Link>
                </Button>
              ) : null}
              <Button
                variant="ghost"
                size="sm"
                disabled={busyId === outfit.id}
                onClick={() => handleRemoveBookmark(outfit)}
              >
                <BookmarkMinus className="h-3.5 w-3.5" />
                Remove bookmark
              </Button>
            </>
          )}
        </div>
      </div>
    </article>
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ft-ink)]">
            My Looks
          </h1>
          <p className="mt-1 text-sm text-[var(--ft-ink-muted)]">
            Manage outfits you created and shared looks you bookmarked.
          </p>
        </div>
        <Button asChild>
          <Link href="/builder">
            <Layers className="h-4 w-4" />
            Build a New Look
          </Link>
        </Button>
      </div>

      {outfitsQuery.isError ? (
        <ErrorBanner
          message={outfitsQuery.error instanceof Error ? outfitsQuery.error.message : "Failed to load looks."}
          onRetry={() => outfitsQuery.refetch()}
        />
      ) : null}

      <section className="space-y-4">
        <h2 className="text-lg font-bold text-[var(--ft-ink)]">
          Created by You ({created.length})
        </h2>
        {created.length === 0 ? (
          <EmptyState
            icon={<Layers className="h-5 w-5" />}
            title="No saved outfits yet"
            description="Combine a Top, Bottom, and Third piece in the Outfit Builder to save and share complete looks."
            action={
              <Button asChild>
                <Link href="/builder">Open Outfit Builder</Link>
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {created.map((o) => renderCard(o, "created"))}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-bold text-[var(--ft-ink)]">
            Bookmarked Shared Looks ({bookmarked.length})
          </h2>
          <p className="text-xs text-[var(--ft-ink-subtle)]">
            Bookmarks reference the original shared outfit. Use &ldquo;Customize this look&rdquo; on any shared look to create your own editable draft.
          </p>
        </div>
        {bookmarked.length === 0 ? (
          <div className="ft-card p-6 text-sm text-[var(--ft-ink-muted)]">
            You haven&rsquo;t bookmarked any shared looks yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {bookmarked.map((o) => renderCard(o, "bookmarked"))}
          </div>
        )}
      </section>
    </div>
  );
}
