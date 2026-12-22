"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  Lock,
  RefreshCw,
  Ruler,
  ShoppingBag,
  Trash2,
  Unlock,
} from "lucide-react";
import { apiRequest, ApiClientError } from "@/lib/api-client";
import {
  loadOutfitDraft,
  saveOutfitDraft,
} from "@/lib/draft-storage";
import { formatINR } from "@/lib/currency";
import {
  AUDIENCE_LABELS,
  DEFAULT_OUTFIT_BUDGET_PAISE,
  OCCASION_LABELS,
  SHOPPABLE_AUDIENCES,
  isAudienceCompatible,
} from "@/lib/constants";
import type {
  Audience,
  FitProfileDTO,
  Occasion,
  OutfitSlot,
  ProductSummaryDTO,
  ThirdSlotType,
} from "@/types";
import type { OutfitEngineResult } from "@/server/domain/outfit-engine";
import { ProductImage } from "@/components/product-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, SelectNative } from "@/components/ui/fields";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { FitAdvisorPanel } from "@/components/fit/fit-advisor-panel";
import { useToast } from "@/components/providers";

interface SlotState {
  productId: string;
  selectedVariantId: string | null;
  isLocked: boolean;
}

interface OutfitBuilderProps {
  catalog: ProductSummaryDTO[];
  initialFitProfile: FitProfileDTO | null;
  isAuthenticated: boolean;
  editingOutfit?: {
    id: string;
    title: string;
    audience?: Audience;
    occasion: Occasion;
    budgetPaise: number;
    thirdSlotType: ThirdSlotType;
    styleNotes: string[];
    items: Array<{
      slot: OutfitSlot;
      productId: string;
      selectedVariantId: string | null;
      isLocked: boolean;
    }>;
  } | null;
}

const OCCASIONS: Occasion[] = ["OFFICE", "CASUAL", "ETHNIC", "PARTY"];
const SLOT_LABELS: Record<OutfitSlot, string> = {
  TOP: "Top",
  BOTTOM: "Bottom",
  THIRD: "Third Piece",
};

export function OutfitBuilder({
  catalog,
  initialFitProfile,
  isAuthenticated,
  editingOutfit,
}: OutfitBuilderProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const productById = React.useMemo(
    () => new Map(catalog.map((p) => [p.id, p])),
    [catalog],
  );
  const productBySlug = React.useMemo(
    () => new Map(catalog.map((p) => [p.slug, p])),
    [catalog],
  );

  const [hydrated, setHydrated] = React.useState(Boolean(editingOutfit));
  const [activeSlotTab, setActiveSlotTab] = React.useState<OutfitSlot>("TOP");
  const [audience, setAudience] = React.useState<Audience>(
    editingOutfit?.audience ?? initialFitProfile?.audience ?? "MEN",
  );
  const [occasion, setOccasion] = React.useState<Occasion>(editingOutfit?.occasion ?? "OFFICE");
  const [budgetRupees, setBudgetRupees] = React.useState(
    editingOutfit ? String(Math.round(editingOutfit.budgetPaise / 100)) : "2500",
  );
  const [thirdSlotType, setThirdSlotType] = React.useState<ThirdSlotType>(
    editingOutfit?.thirdSlotType ?? "ACCESSORY",
  );
  const [title, setTitle] = React.useState(editingOutfit?.title ?? "");
  const [slots, setSlots] = React.useState<Record<OutfitSlot, SlotState | null>>(() => {
    const initial: Record<OutfitSlot, SlotState | null> = {
      TOP: null,
      BOTTOM: null,
      THIRD: null,
    };
    if (editingOutfit) {
      for (const item of editingOutfit.items) {
        initial[item.slot] = {
          productId: item.productId,
          selectedVariantId: item.selectedVariantId,
          isLocked: item.isLocked,
        };
      }
    }
    return initial;
  });
  const [explanations, setExplanations] = React.useState<string[]>(editingOutfit?.styleNotes ?? []);
  const [remixMessage, setRemixMessage] = React.useState<{
    tone: "info" | "warning" | "danger" | "success";
    text: string;
    suggestions?: string[];
  } | null>(null);
  const [conflictSlot, setConflictSlot] = React.useState<OutfitSlot | null>(null);
  const [seenComboKeys, setSeenComboKeys] = React.useState<string[]>([]);
  const [remixing, setRemixing] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [addingCart, setAddingCart] = React.useState(false);
  const [saveDialogOpen, setSaveDialogOpen] = React.useState(false);
  const [pendingThirdType, setPendingThirdType] = React.useState<ThirdSlotType | null>(null);
  const [fitModalProduct, setFitModalProduct] = React.useState<{
    slot: OutfitSlot;
    product: ProductSummaryDTO;
  } | null>(null);
  const [onlyOccasionMatches, setOnlyOccasionMatches] = React.useState(true);
  const pickerSectionRef = React.useRef<HTMLElement | null>(null);
  const pickerHeadingRef = React.useRef<HTMLHeadingElement | null>(null);

  const openSlotPicker = (slot: OutfitSlot) => {
    setActiveSlotTab(slot);
    // Scroll the product picker into view so "Pick item" works clearly on both mobile & desktop
    window.requestAnimationFrame(() => {
      pickerSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      pickerHeadingRef.current?.focus({ preventScroll: true });
    });
  };

  // Hydrate initial draft from sessionStorage and URL query params after mount.
  React.useEffect(() => {
    if (editingOutfit) return;

    const draft = loadOutfitDraft();
    const qpOccasion = searchParams.get("occasion") as Occasion | null;
    const qpBudget = searchParams.get("budget");
    const qpLock = searchParams.get("lock");
    const qpTop = searchParams.get("top");
    const qpBottom = searchParams.get("bottom");
    const qpThird = searchParams.get("third");
    const qpThirdType = searchParams.get("thirdType") as ThirdSlotType | null;
    const qpTitle = searchParams.get("title");

    let nextOcc = draft.occasion;
    let nextBudget = draft.budgetPaise;
    let nextThird = draft.thirdSlotType;
    let nextTitle = draft.title;
    let nextTab: OutfitSlot = "TOP";
    const nextSlots: Record<OutfitSlot, SlotState | null> = {
      TOP: draft.items.TOP,
      BOTTOM: draft.items.BOTTOM,
      THIRD: draft.items.THIRD,
    };

    if (qpOccasion && OCCASIONS.includes(qpOccasion)) {
      nextOcc = qpOccasion;
    }
    if (qpBudget && Number(qpBudget) >= 100 && Number(qpBudget) <= 50000) {
      nextBudget = Math.round(Number(qpBudget) * 100);
    }
    if (qpThirdType === "FOOTWEAR" || qpThirdType === "ACCESSORY") {
      nextThird = qpThirdType;
    }
    if (qpTitle && qpTitle.trim().length > 0) {
      nextTitle = qpTitle.trim().slice(0, 80);
    }
    const assignSlotFromParam = (slot: OutfitSlot, ref: string | null) => {
      if (!ref) return;
      const prod = productBySlug.get(ref) ?? productById.get(ref);
      if (!prod) return;
      if (slot === "THIRD" && (prod.category === "FOOTWEAR" || prod.category === "ACCESSORY")) {
        nextThird = prod.category;
      }
      nextSlots[slot] = {
        productId: prod.id,
        selectedVariantId:
          prod.category === "ACCESSORY"
            ? prod.variants.find((v) => v.isActive && v.stockQuantity > 0)?.id ?? null
            : null,
        isLocked: false,
      };
    };
    if (qpTop || qpBottom || qpThird) {
      assignSlotFromParam("TOP", qpTop);
      assignSlotFromParam("BOTTOM", qpBottom);
      assignSlotFromParam("THIRD", qpThird);
    }
    if (qpLock) {
      const lockedProd = productBySlug.get(qpLock) ?? productById.get(qpLock);
      if (lockedProd) {
        const slot: OutfitSlot =
          lockedProd.category === "TOP"
            ? "TOP"
            : lockedProd.category === "BOTTOM"
              ? "BOTTOM"
              : "THIRD";
        if (lockedProd.category === "FOOTWEAR" || lockedProd.category === "ACCESSORY") {
          nextThird = lockedProd.category;
        }
        nextSlots[slot] = {
          productId: lockedProd.id,
          selectedVariantId:
            lockedProd.category === "ACCESSORY"
              ? lockedProd.variants.find((v) => v.isActive && v.stockQuantity > 0)?.id ?? null
              : null,
          isLocked: true,
        };
        nextTab = "BOTTOM";
      }
    }

    queueMicrotask(() => {
      if (draft?.audience) setAudience(draft.audience);
      setOccasion(nextOcc);
      setBudgetRupees(String(Math.round(nextBudget / 100)));
      setThirdSlotType(nextThird);
      setTitle(nextTitle);
      setSlots(nextSlots);
      setActiveSlotTab(nextTab);
      setHydrated(true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingOutfit?.id]);

  const budgetPaise = Math.max(
    10_000,
    Math.min(5_000_000, Math.round((Number(budgetRupees) || DEFAULT_OUTFIT_BUDGET_PAISE / 100) * 100)),
  );

  // Persist lightweight draft in sessionStorage (IDs, variants, locks, occasion, budget — never prices).
  React.useEffect(() => {
    if (!hydrated || editingOutfit) return;
    saveOutfitDraft({
      version: 1,
      audience,
      occasion,
      budgetPaise,
      thirdSlotType,
      title,
      items: slots,
      updatedAt: new Date().toISOString(),
    });
  }, [hydrated, editingOutfit, audience, occasion, budgetPaise, thirdSlotType, title, slots]);

  // Derived totals from authoritative server catalog prices
  const resolvedItems = (["TOP", "BOTTOM", "THIRD"] as OutfitSlot[]).map((slot) => {
    const state = slots[slot];
    if (!state) return { slot, state: null, product: null, variant: null, issue: null as string | null };
    const product = productById.get(state.productId) ?? null;
    if (!product || !product.isActive) {
      return {
        slot,
        state,
        product: null,
        variant: null,
        issue: "This saved item is no longer available. Please pick a replacement.",
      };
    }
    const variant = state.selectedVariantId
      ? product.variants.find((v) => v.id === state.selectedVariantId) ?? null
      : null;
    let issue: string | null = null;
    if (!product.inStock) {
      issue = "Currently out of stock. Replace to complete your look.";
    } else if (variant && (!variant.isActive || variant.stockQuantity <= 0)) {
      issue = `Size ${variant.sizeLabel} is out of stock. Please pick another size.`;
    }
    return { slot, state, product, variant, issue };
  });

  const totalPricePaise = resolvedItems.reduce(
    (sum, item) => sum + (item.product?.pricePaise ?? 0),
    0,
  );
  const budgetDeltaPaise = budgetPaise - totalPricePaise;
  const filledCount = resolvedItems.filter((i) => i.product !== null).length;
  const allThreeFilled = filledCount === 3;
  const allLocked =
    Boolean(slots.TOP?.isLocked) &&
    Boolean(slots.BOTTOM?.isLocked) &&
    Boolean(slots.THIRD?.isLocked);
  const allSizesSelected = resolvedItems.every(
    (i) => i.product && i.variant && i.variant.isActive && i.variant.stockQuantity > 0,
  );
  const slotDisplayName = (slot: OutfitSlot) =>
    slot === "THIRD" ? (thirdSlotType === "FOOTWEAR" ? "Footwear" : "Accessory") : SLOT_LABELS[slot];
  const missingSlotNames = resolvedItems
    .filter((i) => i.product === null)
    .map((i) => slotDisplayName(i.slot));
  const stockIssueSlotNames = resolvedItems
    .filter((i) => i.product !== null && Boolean(i.issue))
    .map((i) => slotDisplayName(i.slot));
  const missingSizeSlotNames = resolvedItems
    .filter(
      (i) =>
        i.product !== null &&
        !i.issue &&
        (!i.variant || !i.variant.isActive || i.variant.stockQuantity <= 0),
    )
    .map((i) => slotDisplayName(i.slot));
  const validationHint = !allThreeFilled
    ? `Select ${missingSlotNames.join(" & ")} to enable Save Look and Add to Cart.`
    : stockIssueSlotNames.length > 0
      ? `Replace or update out-of-stock item in: ${stockIssueSlotNames.join(", ")}.`
      : missingSizeSlotNames.length > 0
        ? `Choose an in-stock size for ${missingSizeSlotNames.join(" & ")} to enable Add to Cart.`
        : null;

  // Eligible products for currently selected slot tab
  const expectedCategoryForTab =
    activeSlotTab === "TOP"
      ? "TOP"
      : activeSlotTab === "BOTTOM"
        ? "BOTTOM"
        : thirdSlotType;

  const pickerProducts = React.useMemo(
    () =>
      catalog.filter(
        (p) =>
          p.category === expectedCategoryForTab &&
          isAudienceCompatible(p.audience, audience) &&
          (!onlyOccasionMatches || p.occasions.includes(occasion)),
      ),
    [catalog, expectedCategoryForTab, audience, onlyOccasionMatches, occasion],
  );

  const selectProductForSlot = (slot: OutfitSlot, product: ProductSummaryDTO) => {
    const defaultVariantId =
      product.category === "ACCESSORY"
        ? product.variants.find((v) => v.isActive && v.stockQuantity > 0)?.id ?? null
        : null;

    setSlots((prev) => ({
      ...prev,
      [slot]: {
        productId: product.id,
        selectedVariantId: defaultVariantId,
        isLocked: false,
      },
    }));
    setConflictSlot(null);
    setRemixMessage(null);
    setSeenComboKeys([]);
  };

  const toggleLock = (slot: OutfitSlot) => {
    setSlots((prev) => {
      const current = prev[slot];
      if (!current) return prev;
      return {
        ...prev,
        [slot]: { ...current, isLocked: !current.isLocked },
      };
    });
    setConflictSlot(null);
  };

  const clearSlot = (slot: OutfitSlot) => {
    setSlots((prev) => ({ ...prev, [slot]: null }));
    setConflictSlot(null);
    setRemixMessage(null);
  };

  const setSlotVariant = (slot: OutfitSlot, variantId: string | null) => {
    setSlots((prev) => {
      const current = prev[slot];
      if (!current) return prev;
      return { ...prev, [slot]: { ...current, selectedVariantId: variantId } };
    });
    setConflictSlot(null);
  };

  const requestThirdSlotChange = (nextType: ThirdSlotType) => {
    if (nextType === thirdSlotType) return;
    if (slots.THIRD) {
      setPendingThirdType(nextType);
    } else {
      setThirdSlotType(nextType);
      setSeenComboKeys([]);
    }
  };

  const confirmThirdSlotChange = () => {
    if (!pendingThirdType) return;
    setThirdSlotType(pendingThirdType);
    setSlots((prev) => ({ ...prev, THIRD: null }));
    setPendingThirdType(null);
    setSeenComboKeys([]);
    setRemixMessage(null);
  };

  const handleRemix = async (mode: "INITIAL" | "REMIX" = "REMIX") => {
    setRemixing(true);
    setConflictSlot(null);
    setRemixMessage(null);

    const currentItems = (["TOP", "BOTTOM", "THIRD"] as OutfitSlot[])
      .map((slot) => {
        const s = slots[slot];
        if (!s) return null;
        return {
          slot,
          productId: s.productId,
          selectedVariantId: s.selectedVariantId,
          isLocked: s.isLocked,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    try {
      const res = await apiRequest<OutfitEngineResult>("/api/outfits/suggest", {
        method: "POST",
        body: JSON.stringify({
          audience,
          occasion,
          budgetPaise,
          thirdSlotType,
          currentItems,
          excludedCombinationKeys: mode === "REMIX" ? seenComboKeys : [],
          mode,
        }),
      });

      if (res.status === "CONFLICT") {
        setConflictSlot(res.conflictSlot);
        setRemixMessage({
          tone: "danger",
          text: res.message,
          suggestions: res.suggestions,
        });
        return;
      }

      if (res.status === "NO_MATCH") {
        setRemixMessage({
          tone: "warning",
          text: res.message,
          suggestions: res.suggestions,
        });
        return;
      }

      if (res.status === "ONLY_CURRENT_VALID") {
        setRemixMessage({
          tone: "info",
          text: res.message,
          suggestions: res.suggestions,
        });
        if (res.explanations.length > 0) setExplanations(res.explanations);
        return;
      }

      if (res.items) {
        const nextSlots: Record<OutfitSlot, SlotState | null> = {
          TOP: null,
          BOTTOM: null,
          THIRD: null,
        };
        for (const item of res.items) {
          nextSlots[item.slot] = {
            productId: item.productId,
            selectedVariantId: item.selectedVariantId,
            isLocked: item.isLocked,
          };
        }
        setSlots(nextSlots);
        setExplanations(res.explanations);
        if (res.combinationKey) {
          setSeenComboKeys((prev) =>
            prev.includes(res.combinationKey!) ? prev : [...prev.slice(-30), res.combinationKey!],
          );
        }
        setRemixMessage({
          tone: "success",
          text: res.message,
        });
      }
    } catch (err) {
      setRemixMessage({
        tone: "danger",
        text: err instanceof Error ? err.message : "Could not generate a matching look.",
      });
    } finally {
      setRemixing(false);
    }
  };

  const handleSaveLook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allThreeFilled) {
      notify({
        title: "Complete all three slots first",
        description: "Pick a Top, Bottom, and Third piece before saving.",
        tone: "error",
      });
      return;
    }
    if (!isAuthenticated) {
      saveOutfitDraft({
        version: 1,
        audience,
        occasion,
        budgetPaise,
        thirdSlotType,
        title,
        items: slots,
        updatedAt: new Date().toISOString(),
      });
      router.push(`/sign-in?next=${encodeURIComponent("/builder")}`);
      return;
    }

    const itemsPayload = (["TOP", "BOTTOM", "THIRD"] as OutfitSlot[]).map((slot) => ({
      slot,
      productId: slots[slot]!.productId,
      selectedVariantId: slots[slot]!.selectedVariantId,
      isLocked: slots[slot]!.isLocked,
    }));

    setSaving(true);
    try {
      const lookTitle = title.trim() || `${OCCASION_LABELS[occasion]} Look`;
      if (editingOutfit) {
        await apiRequest(`/api/outfits/${editingOutfit.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            title: lookTitle,
            audience,
            occasion,
            budgetPaise,
            thirdSlotType,
            styleNotes: explanations,
            items: itemsPayload,
          }),
        });
        notify({ title: "Look updated", description: lookTitle, tone: "success" });
      } else {
        await apiRequest("/api/outfits", {
          method: "POST",
          body: JSON.stringify({
            title: lookTitle,
            audience,
            occasion,
            budgetPaise,
            thirdSlotType,
            styleNotes: explanations,
            items: itemsPayload,
          }),
        });
        notify({ title: "Look saved to My Looks", description: lookTitle, tone: "success" });
      }
      setSaveDialogOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["outfits"] });
      router.push("/lookbook");
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        router.push(`/sign-in?next=${encodeURIComponent("/builder")}`);
        return;
      }
      notify({
        title: "Could not save outfit",
        description: err instanceof Error ? err.message : "Please try again.",
        tone: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAddOutfitToCart = async () => {
    if (!allThreeFilled) {
      notify({
        title: "Outfit incomplete",
        description: "Select a Top, Bottom, and Third item first.",
        tone: "error",
      });
      return;
    }
    if (!allSizesSelected) {
      notify({
        title: "Select available sizes",
        description: "Choose an in-stock size for every piece before adding the outfit to cart.",
        tone: "error",
      });
      return;
    }
    if (!isAuthenticated) {
      router.push(`/sign-in?next=${encodeURIComponent("/builder")}`);
      return;
    }

    setAddingCart(true);
    try {
      await apiRequest("/api/cart/outfit", {
        method: "POST",
        body: JSON.stringify({
          items: (["TOP", "BOTTOM", "THIRD"] as OutfitSlot[]).map((slot) => ({
            slot,
            variantId: slots[slot]!.selectedVariantId!,
            quantity: 1,
          })),
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      await queryClient.invalidateQueries({ queryKey: ["cart"] });
      notify({
        title: "Complete look added to cart",
        description: `All 3 pieces added (${formatINR(totalPricePaise)}).`,
        tone: "success",
      });
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        router.push(`/sign-in?next=${encodeURIComponent("/builder")}`);
        return;
      }
      notify({
        title: "Could not add outfit to cart",
        description: err instanceof Error ? err.message : "No items were added.",
        tone: "error",
      });
    } finally {
      setAddingCart(false);
    }
  };

  return (
    <div className="space-y-6 pb-24 lg:pb-0">
      {/* Header & Constraints Bar */}
      <div className="ft-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--ft-ink)]">
              {editingOutfit ? `Editing: ${editingOutfit.title}` : "Outfit Builder"}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--ft-ink-muted)]">
              Select pieces across 3 slots, lock items you love, and remix matching alternatives within your budget.
            </p>
          </div>
          <Badge tone="neutral">Rule-based · No AI</Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-1">
          <div>
            <Label htmlFor="builder-audience">Section</Label>
            <SelectNative
              id="builder-audience"
              value={audience}
              onChange={(e) => {
                const nextAudience = e.target.value as Audience;
                setAudience(nextAudience);
                setSeenComboKeys([]);
                setConflictSlot(null);
              }}
              className="mt-1"
            >
              {SHOPPABLE_AUDIENCES.map((a) => (
                <option key={a} value={a}>{AUDIENCE_LABELS[a]} (+ Unisex)</option>
              ))}
            </SelectNative>
          </div>

          <div>
            <Label htmlFor="builder-occasion">Occasion</Label>
            <SelectNative
              id="builder-occasion"
              value={occasion}
              onChange={(e) => {
                setOccasion(e.target.value as Occasion);
                setSeenComboKeys([]);
                setConflictSlot(null);
              }}
              className="mt-1"
            >
              {OCCASIONS.map((o) => (
                <option key={o} value={o}>{OCCASION_LABELS[o]}</option>
              ))}
            </SelectNative>
          </div>

          <div>
            <Label htmlFor="builder-budget">Total Budget (₹)</Label>
            <Input
              id="builder-budget"
              type="number"
              min={100}
              max={50000}
              step={100}
              value={budgetRupees}
              onChange={(e) => {
                setBudgetRupees(e.target.value);
                setSeenComboKeys([]);
                setConflictSlot(null);
              }}
              className="mt-1"
            />
          </div>

          <div>
            <Label className="block">Third Slot Type</Label>
            <div className="mt-1 grid grid-cols-2 rounded-lg border border-[var(--ft-border-strong)] p-0.5 bg-[var(--ft-surface-muted)]">
              {(["ACCESSORY", "FOOTWEAR"] as ThirdSlotType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={thirdSlotType === t}
                  onClick={() => requestThirdSlotChange(t)}
                  className={`rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    thirdSlotType === t
                      ? "bg-white text-[var(--ft-ink)] shadow-xs"
                      : "text-[var(--ft-ink-muted)] hover:text-[var(--ft-ink)]"
                  }`}
                >
                  {t === "FOOTWEAR" ? "Footwear" : "Accessory"}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-end">
            <Button
              className="w-full"
              onClick={() => handleRemix(allThreeFilled ? "REMIX" : "INITIAL")}
              disabled={remixing || allLocked}
              title={allLocked ? "Unlock at least one slot to remix" : undefined}
            >
              <RefreshCw className={`h-4 w-4 ${remixing ? "animate-spin" : ""}`} />
              {allLocked
                ? "All Slots Locked"
                : remixing
                  ? "Finding match..."
                  : allThreeFilled
                    ? "Lock & Remix"
                    : "Complete My Look"}
            </Button>
          </div>
        </div>

        {remixMessage ? (
          <div
            role={remixMessage.tone === "danger" ? "alert" : "status"}
            className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${
              remixMessage.tone === "danger"
                ? "border-[#fecaca] bg-[var(--ft-danger-soft)] text-[var(--ft-danger)]"
                : remixMessage.tone === "warning"
                  ? "border-[#fed7aa] bg-[var(--ft-warning-soft)] text-[var(--ft-warning)]"
                  : remixMessage.tone === "success"
                    ? "border-[#bbf7d0] bg-[var(--ft-success-soft)] text-[var(--ft-success)]"
                    : "border-[var(--ft-border-strong)] bg-[var(--ft-bg)] text-[var(--ft-ink)]"
            }`}
          >
            <p className="font-semibold flex items-center gap-1.5">
              {remixMessage.tone === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              )}
              {remixMessage.text}
            </p>
            {remixMessage.suggestions && remixMessage.suggestions.length > 0 ? (
              <ul className="list-disc pl-5 space-y-0.5 text-[11px] opacity-90">
                {remixMessage.suggestions.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Desktop split layout: Product Picker left, Sticky Outfit Board right */}
      <div className="grid gap-6 lg:grid-cols-[1.25fr_0.95fr] lg:items-start">
        {/* Product selection panel */}
        <section
          id="builder-slot-picker"
          ref={pickerSectionRef}
          aria-label="Choose items by slot"
          className="space-y-4 min-w-0 scroll-mt-20"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              ref={pickerHeadingRef}
              tabIndex={-1}
              className="text-sm font-bold text-[var(--ft-ink)] focus:outline-none"
            >
              Choose {slotDisplayName(activeSlotTab)}{" "}
              <span className="font-normal text-[var(--ft-ink-muted)]">
                ({pickerProducts.length} {onlyOccasionMatches ? `${OCCASION_LABELS[occasion].toLowerCase()} ` : ""}option{pickerProducts.length === 1 ? "" : "s"})
              </span>
            </h2>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5 overflow-x-auto">
              {(["TOP", "BOTTOM", "THIRD"] as OutfitSlot[]).map((slot) => {
                const active = activeSlotTab === slot;
                const filled = Boolean(slots[slot]);
                const locked = Boolean(slots[slot]?.isLocked);
                return (
                  <button
                    key={slot}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setActiveSlotTab(slot)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? "border-[var(--ft-brand)] bg-[var(--ft-brand-soft)] text-[var(--ft-brand)]"
                        : "border-[var(--ft-border)] bg-white text-[var(--ft-ink-muted)] hover:text-[var(--ft-ink)]"
                    }`}
                  >
                    {slot === "THIRD"
                      ? thirdSlotType === "FOOTWEAR"
                        ? "Footwear"
                        : "Accessory"
                      : SLOT_LABELS[slot]}
                    {locked ? <Lock className="h-3 w-3" /> : filled ? <CheckCircle2 className="h-3 w-3 text-[var(--ft-success)]" /> : null}
                  </button>
                );
              })}
            </div>

            <label className="inline-flex items-center gap-1.5 text-xs text-[var(--ft-ink-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={onlyOccasionMatches}
                onChange={(e) => setOnlyOccasionMatches(e.target.checked)}
                className="rounded accent-[var(--ft-brand)]"
              />
              {OCCASION_LABELS[occasion]} only
            </label>
          </div>

          {pickerProducts.length === 0 ? (
            <div className="ft-card p-6 text-center text-sm text-[var(--ft-ink-muted)]">
              No items match this slot and occasion. Uncheck &ldquo;{OCCASION_LABELS[occasion]} only&rdquo; to browse all {expectedCategoryForTab.toLowerCase()} options.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {pickerProducts.map((p) => {
                const isSelected = slots[activeSlotTab]?.productId === p.id;
                return (
                  <div
                    key={p.id}
                    className={`ft-card overflow-hidden flex flex-col ${
                      isSelected ? "ring-2 ring-[var(--ft-brand)]" : ""
                    }`}
                  >
                    <Link href={`/products/${p.slug}`} className="block relative">
                      <ProductImage src={p.images[0]} alt={p.imageAlt} className="aspect-[5/6]" />
                      {!p.inStock ? (
                        <Badge tone="danger" className="absolute left-2 top-2 bg-white/95">
                          Out of stock
                        </Badge>
                      ) : null}
                    </Link>
                    <div className="p-2.5 flex flex-1 flex-col">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--ft-ink-subtle)] truncate">
                        {p.brand}
                      </p>
                      <p className="text-xs font-semibold text-[var(--ft-ink)] line-clamp-2 mt-0.5">
                        {p.name}
                      </p>
                      <p className="text-xs font-bold text-[var(--ft-ink)] mt-1">
                        {formatINR(p.pricePaise)}
                      </p>
                      <div className="mt-auto pt-2">
                        <Button
                          size="sm"
                          variant={isSelected ? "subtle" : "outline"}
                          className="w-full min-h-9"
                          disabled={!p.inStock}
                          onClick={() => selectProductForSlot(activeSlotTab, p)}
                        >
                          {isSelected ? "Selected" : "Use in Look"}
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Sticky Outfit Board */}
        <aside aria-label="Your outfit board" className="space-y-4 lg:sticky lg:top-24 min-w-0">
          <div className="ft-card p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[var(--ft-ink)]">
                Your Look ({filledCount}/3)
              </h2>
              <Badge tone={budgetDeltaPaise >= 0 ? "success" : "danger"}>
                {budgetDeltaPaise >= 0
                  ? `${formatINR(budgetDeltaPaise)} left`
                  : `${formatINR(Math.abs(budgetDeltaPaise))} over`}
              </Badge>
            </div>

            {/* 3 stacked outfit slots */}
            <div className="space-y-3">
              {resolvedItems.map(({ slot, state, product, issue }) => {
                const isConflict = conflictSlot === slot;
                return (
                  <div
                    key={slot}
                    className={`rounded-xl border p-3 transition-colors ${
                      isConflict
                        ? "border-[var(--ft-danger)] bg-[var(--ft-danger-soft)]"
                        : state?.isLocked
                          ? "border-[var(--ft-ink)] bg-[#faf9f7]"
                          : "border-[var(--ft-border)] bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <button
                        type="button"
                        onClick={() => openSlotPicker(slot)}
                        className="text-[11px] font-bold uppercase tracking-wider text-[var(--ft-ink-subtle)] hover:text-[var(--ft-brand)] cursor-pointer"
                      >
                        {slot === "THIRD"
                          ? thirdSlotType === "FOOTWEAR"
                            ? "Third · Footwear"
                            : "Third · Accessory"
                          : SLOT_LABELS[slot]}
                      </button>

                      {state ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => toggleLock(slot)}
                            aria-pressed={state.isLocked}
                            aria-label={state.isLocked ? `Unlock ${SLOT_LABELS[slot]}` : `Lock ${SLOT_LABELS[slot]}`}
                            className={`inline-flex min-h-8 items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                              state.isLocked
                                ? "border-[var(--ft-ink)] bg-[var(--ft-ink)] text-white"
                                : "border-[var(--ft-border-strong)] bg-white text-[var(--ft-ink-muted)] hover:text-[var(--ft-ink)]"
                            }`}
                          >
                            {state.isLocked ? (
                              <>
                                <Lock className="h-3 w-3" /> Locked
                              </>
                            ) : (
                              <>
                                <Unlock className="h-3 w-3" /> Lock
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${SLOT_LABELS[slot]}`}
                            onClick={() => clearSlot(slot)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--ft-ink-subtle)] hover:bg-[var(--ft-surface-muted)] hover:text-[var(--ft-danger)] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : null}
                    </div>

                    {product ? (
                      <div className="space-y-2.5">
                        <div className="flex gap-3">
                          <ProductImage
                            src={product.images[0]}
                            alt={product.imageAlt}
                            className="h-20 w-16 rounded-lg shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--ft-ink-subtle)]">
                              {product.brand}
                            </p>
                            <Link
                              href={`/products/${product.slug}`}
                              className="text-xs font-semibold text-[var(--ft-ink)] hover:text-[var(--ft-brand)] line-clamp-2"
                            >
                              {product.name}
                            </Link>
                            <p className="text-xs font-bold text-[var(--ft-ink)] mt-0.5">
                              {formatINR(product.pricePaise)}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            aria-label={`Choose size for ${product.name}`}
                            value={state?.selectedVariantId ?? ""}
                            onChange={(e) => setSlotVariant(slot, e.target.value || null)}
                            className={`h-8 flex-1 min-w-[110px] rounded-md border px-2 text-xs text-[var(--ft-ink)] ${
                              allThreeFilled && !state?.selectedVariantId
                                ? "border-[#d97706] bg-[var(--ft-warning-soft)]"
                                : "border-[var(--ft-border-strong)] bg-white"
                            }`}
                          >
                            <option value="">Select size...</option>
                            {product.variants.map((v) => (
                              <option
                                key={v.id}
                                value={v.id}
                                disabled={!v.isActive || v.stockQuantity <= 0}
                              >
                                {v.sizeLabel === "ONE_SIZE"
                                  ? "One Size"
                                  : product.category === "FOOTWEAR"
                                    ? `UK ${v.sizeLabel}`
                                    : v.sizeLabel}
                                {!v.isActive || v.stockQuantity <= 0 ? " (Out)" : ""}
                              </option>
                            ))}
                          </select>

                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8"
                            onClick={() => setFitModalProduct({ slot, product })}
                          >
                            <Ruler className="h-3 w-3" />
                            Check fit
                          </Button>
                        </div>

                        {issue ? (
                          <p className="text-[11px] font-medium text-[var(--ft-danger)]">{issue}</p>
                        ) : null}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between py-2">
                        <p className="text-xs text-[var(--ft-ink-subtle)]">
                          {issue ?? "No item selected yet."}
                        </p>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openSlotPicker(slot)}
                        >
                          Pick item
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Rule-derived explanations */}
            {explanations.length > 0 ? (
              <div className="rounded-xl bg-[var(--ft-bg)] border border-[var(--ft-border)] p-3 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ft-ink-muted)]">
                  Why this combination works
                </p>
                <ul className="list-disc pl-4 space-y-0.5 text-xs text-[var(--ft-ink-muted)]">
                  {explanations.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            {/* Totals & Desktop Actions */}
            <div className="border-t border-[var(--ft-border)] pt-4 space-y-3">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-medium text-[var(--ft-ink-muted)]">Combined Total</span>
                <span className="text-xl font-bold text-[var(--ft-ink)]">
                  {formatINR(totalPricePaise)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  disabled={!allThreeFilled}
                  onClick={() => {
                    if (!isAuthenticated) {
                      notify({
                        title: "Sign in to save your look",
                        description: "Your current draft is preserved while you sign in.",
                        tone: "info",
                      });
                      router.push(`/sign-in?next=${encodeURIComponent("/builder")}`);
                      return;
                    }
                    setSaveDialogOpen(true);
                  }}
                >
                  <Bookmark className="h-4 w-4" />
                  {editingOutfit ? "Save Changes" : "Save Look"}
                </Button>
                <Button
                  disabled={!allThreeFilled || !allSizesSelected || addingCart}
                  onClick={handleAddOutfitToCart}
                >
                  <ShoppingBag className="h-4 w-4" />
                  {addingCart ? "Adding..." : "Add Look to Cart"}
                </Button>
              </div>

              {validationHint ? (
                <p
                  role="status"
                  aria-live="polite"
                  className="text-[11px] font-medium text-[var(--ft-warning)] bg-[var(--ft-warning-soft)] border border-[#fed7aa] rounded-lg px-3 py-2 text-center"
                >
                  {validationHint}
                </p>
              ) : null}
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile sticky action bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--ft-border)] bg-white/95 p-3 backdrop-blur lg:hidden">
        {validationHint ? (
          <p
            role="status"
            className="mx-auto mb-1.5 max-w-xl text-center text-[11px] font-medium text-[var(--ft-warning)]"
          >
            {validationHint}
          </p>
        ) : null}
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
          <div>
            <p className="text-[11px] text-[var(--ft-ink-subtle)]">
              {filledCount}/3 · {budgetDeltaPaise >= 0 ? `${formatINR(budgetDeltaPaise)} left` : "Over budget"}
            </p>
            <p className="text-base font-bold text-[var(--ft-ink)]">{formatINR(totalPricePaise)}</p>
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={!allThreeFilled}
              onClick={() => {
                if (!isAuthenticated) {
                  router.push(`/sign-in?next=${encodeURIComponent("/builder")}`);
                  return;
                }
                setSaveDialogOpen(true);
              }}
            >
              Save
            </Button>
            <Button size="sm" aria-label="Add complete look to cart" disabled={!allThreeFilled || !allSizesSelected || addingCart} onClick={handleAddOutfitToCart}>
              Add to Cart
            </Button>
          </div>
        </div>
      </div>

      {/* Save Look Dialog */}
      <Dialog
        open={saveDialogOpen}
        onOpenChange={setSaveDialogOpen}
      >
        <DialogContent
          title={editingOutfit ? "Save Look Changes" : "Save Your Outfit"}
          description="Give this outfit a memorable name so you can revisit, share, or customize it later."
        >
          <form onSubmit={handleSaveLook} className="space-y-4">
            <div>
              <Label htmlFor="save-look-title">Outfit Name</Label>
              <Input
                id="save-look-title"
                required
                minLength={2}
                maxLength={80}
                placeholder={`e.g. ${OCCASION_LABELS[occasion]} Crisp Under ${formatINR(budgetPaise)}`}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1"
              />
            </div>
            <div className="rounded-lg bg-[var(--ft-bg)] p-3 text-xs text-[var(--ft-ink-muted)]">
              Total: <strong className="text-[var(--ft-ink)]">{formatINR(totalPricePaise)}</strong> ·{" "}
              {OCCASION_LABELS[occasion]} · Budget {formatINR(budgetPaise)}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setSaveDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save to My Looks"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Third-slot switch confirmation dialog */}
      <Dialog
        open={pendingThirdType !== null}
        onOpenChange={(open) => !open && setPendingThirdType(null)}
      >
        <DialogContent
          title="Switch third slot category?"
          description={`Switching to ${pendingThirdType?.toLowerCase()} will remove your currently selected third item from the draft.`}
        >
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setPendingThirdType(null)}>
              Keep current item
            </Button>
            <Button onClick={confirmThirdSlotChange}>Switch &amp; remove item</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Per-slot Fit Advisor Dialog */}
      <Dialog
        open={fitModalProduct !== null}
        onOpenChange={(open) => !open && setFitModalProduct(null)}
      >
        {fitModalProduct ? (
          <DialogContent
            title={`Fit Check · ${fitModalProduct.product.name}`}
            description="Check your recommended size for this specific product."
            className="max-w-xl"
          >
            <FitAdvisorPanel
              productId={fitModalProduct.product.id}
              productName={fitModalProduct.product.name}
              category={fitModalProduct.product.category}
              initialProfile={initialFitProfile}
              onSelectRecommendedSize={(_sz, variantId) => {
                if (variantId) {
                  setSlotVariant(fitModalProduct.slot, variantId);
                  setFitModalProduct(null);
                  notify({
                    title: "Size applied",
                    description: `Updated ${SLOT_LABELS[fitModalProduct.slot]} size in your look.`,
                    tone: "success",
                  });
                }
              }}
            />
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}
