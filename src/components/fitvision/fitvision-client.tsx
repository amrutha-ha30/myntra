"use client";

import * as React from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  ShoppingBag,
  Trash2,
  Upload,
  Wand2,
} from "lucide-react";
import type { Audience, ColorFamily, Occasion, ProductSummaryDTO } from "@/types";
import type {
  BodyProfileEstimate,
  FitVisionFitPreference,
  FitVisionOutfitRecommendation,
  FitVisionRecommendResult,
} from "@/server/domain/fitvision-engine";
import type { TryOnStatusDTO } from "@/server/services/fitvision-tryon.service";
import {
  analyzeFullBodyPose,
  compressImageToDataUrl,
  drawPoseOverlay,
  loadImageElement,
  rasterizeProductImageToPng,
  validatePhotoFile,
  type PoseLandmarkPoint,
} from "@/lib/fitvision-pose";
import {
  AUDIENCE_LABELS,
  COLOR_FAMILY_LABELS,
  OCCASION_LABELS,
  SHOPPABLE_AUDIENCES,
  isAudienceCompatible,
} from "@/lib/constants";
import { formatINR } from "@/lib/currency";
import { ApiClientError, apiRequest } from "@/lib/api-client";
import {
  buildInitialTryOnSelections,
  getSelectableTryOnProducts,
  type TryOnSelectionMap,
  type TryOnSlotCategory,
} from "@/lib/fitvision-tryon-capabilities";
import { TryOnOutfitSelector } from "@/components/fitvision/tryon-outfit-selector";
import { ProductImage } from "@/components/product-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, SelectNative } from "@/components/ui/fields";
import { useToast } from "@/components/providers";
import { cn } from "@/lib/utils";

interface FitVisionClientProps {
  catalog: ProductSummaryDTO[];
  initialTryOnStatus: TryOnStatusDTO;
}

const FIT_OPTIONS: Array<{ value: FitVisionFitPreference; label: string }> = [
  { value: "SLIM", label: "Slim" },
  { value: "REGULAR", label: "Regular" },
  { value: "RELAXED", label: "Relaxed" },
  { value: "OVERSIZED", label: "Oversized" },
];

const BUDGET_PRESETS = [2500, 4000, 6000, 10000];

const COLOR_OPTIONS = Object.entries(COLOR_FAMILY_LABELS) as Array<[ColorFamily, string]>;

const FRAME_LABELS: Record<BodyProfileEstimate["frameType"], string> = {
  BROAD_SHOULDERS: "Broader Shoulders",
  BALANCED: "Balanced Frame",
  LOWER_EMPHASIS: "Broader Lower Frame",
};

const TORSO_LABELS: Record<BodyProfileEstimate["torsoType"], string> = {
  LONG_TORSO: "Longer Torso Estimate",
  BALANCED_PROPORTIONS: "Balanced Torso/Legs",
  LONG_LEGS: "Longer Legs Estimate",
};

const STEPS = [
  { id: 1, label: "Upload Photo" },
  { id: 2, label: "Personalise" },
  { id: 3, label: "Get Recommendations" },
  { id: 4, label: "Virtual Try-On" },
] as const;

export function FitVisionClient({
  catalog,
  initialTryOnStatus,
}: FitVisionClientProps) {
  const queryClient = useQueryClient();
  const { notify } = useToast();

  // Step 1: Photo & MediaPipe Pose
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const loadedImageRef = React.useRef<HTMLImageElement | null>(null);

  const [photoUrl, setPhotoUrl] = React.useState<string | null>(null);
  const [photoName, setPhotoName] = React.useState<string | null>(null);
  const [analyzingPose, setAnalyzingPose] = React.useState(false);
  const [poseError, setPoseError] = React.useState<string | null>(null);
  const [poseWarnings, setPoseWarnings] = React.useState<string[]>([]);
  const [landmarks, setLandmarks] = React.useState<PoseLandmarkPoint[]>([]);
  const [showOverlay, setShowOverlay] = React.useState(true);
  const [bodyProfile, setBodyProfile] = React.useState<BodyProfileEstimate | null>(null);

  // Step 2: Personalise
  const [audience, setAudience] = React.useState<Audience>("MEN");
  const [preferredFit, setPreferredFit] = React.useState<FitVisionFitPreference>("REGULAR");
  const [occasion, setOccasion] = React.useState<Occasion>("OFFICE");
  const [budgetRupees, setBudgetRupees] = React.useState("4000");
  const [preferredColors, setPreferredColors] = React.useState<ColorFamily[]>([]);
  const [thirdSlotType, setThirdSlotType] = React.useState<"ANY" | "FOOTWEAR" | "ACCESSORY">("ANY");

  // Step 3: Recommendations
  const [loadingRecs, setLoadingRecs] = React.useState(false);
  const [recError, setRecError] = React.useState<string | null>(null);
  const [recResult, setRecResult] = React.useState<FitVisionRecommendResult | null>(null);
  const [addingOutfitKey, setAddingOutfitKey] = React.useState<string | null>(null);
  const [selectedVariantByItemKey, setSelectedVariantByItemKey] = React.useState<Record<string, string>>({});
  const [thirdPartyConsent, setThirdPartyConsent] = React.useState(false);
  const [guardianConsent, setGuardianConsent] = React.useState(false);

  const audienceCatalog = React.useMemo(
    () => catalog.filter((p) => isAudienceCompatible(p.audience, audience)),
    [catalog, audience],
  );

  // Step 4: Virtual Try-On (Free Hugging Face ZeroGPU — defaults to built-in demo model)
  const tryOnProductsByCategory = React.useMemo<Record<TryOnSlotCategory, ProductSummaryDTO[]>>(
    () => ({
      TOP: getSelectableTryOnProducts(audienceCatalog, "TOP"),
      BOTTOM: getSelectableTryOnProducts(audienceCatalog, "BOTTOM"),
      FOOTWEAR: getSelectableTryOnProducts(audienceCatalog, "FOOTWEAR"),
    }),
    [audienceCatalog],
  );
  const [tryOnStatus] = React.useState<TryOnStatusDTO>(initialTryOnStatus);
  const [useDemoModel, setUseDemoModel] = React.useState(true);
  const [tryOnSelections, setTryOnSelections] = React.useState<TryOnSelectionMap>(() =>
    buildInitialTryOnSelections(catalog),
  );
  const [tryOnPhase, setTryOnPhase] = React.useState<
    "idle" | "queued" | "generating" | "success" | "queue_busy" | "quota_exhausted" | "error"
  >("idle");
  const [tryOnRunMode, setTryOnRunMode] = React.useState<"outfit" | "top">("outfit");
  const [tryOnElapsedSec, setTryOnElapsedSec] = React.useState(0);
  const [tryOnError, setTryOnError] = React.useState<string | null>(null);
  const [tryOnPreviewUrl, setTryOnPreviewUrl] = React.useState<string | null>(null);
  const [tryOnPreviewMeta, setTryOnPreviewMeta] = React.useState<{
    productName: string;
    model: string;
    provider: string;
    usedDemoModel: boolean;
    categoriesUsed: TryOnSlotCategory[];
    itemNames: string[];
  } | null>(null);

  const generatingTryOn = tryOnPhase === "queued" || tryOnPhase === "generating";
  const selectedTryOnProduct =
    tryOnProductsByCategory.TOP.find((p) => p.id === tryOnSelections.TOP) ?? null;
  const selectedBottomProduct =
    tryOnProductsByCategory.BOTTOM.find((p) => p.id === tryOnSelections.BOTTOM) ?? null;
  const selectedFootwearProduct =
    tryOnProductsByCategory.FOOTWEAR.find((p) => p.id === tryOnSelections.FOOTWEAR) ?? null;
  const hasAnySelectedTryOnProduct = Boolean(
    selectedTryOnProduct || selectedBottomProduct || selectedFootwearProduct,
  );
  const includesKidsTryOnProduct = Boolean(
    audience === "KIDS" ||
      selectedTryOnProduct?.audience === "KIDS" ||
      selectedBottomProduct?.audience === "KIDS" ||
      selectedFootwearProduct?.audience === "KIDS",
  );
  const activePersonPreviewUrl =
    useDemoModel || !photoUrl ? tryOnStatus.demoModelUrl : photoUrl;

  // Elapsed timer + queue -> generating transition during active try-on requests
  React.useEffect(() => {
    if (!generatingTryOn) return;
    const interval = window.setInterval(() => {
      setTryOnElapsedSec((prev) => {
        const next = prev + 1;
        if (next === 4) {
          setTryOnPhase((curr) => (curr === "queued" ? "generating" : curr));
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [generatingTryOn]);

  // Cleanup object URL on unmount
  React.useEffect(() => {
    return () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    };
  }, [photoUrl]);

  // Redraw pose skeleton canvas when overlay visibility or landmarks change
  React.useEffect(() => {
    const canvas = canvasRef.current;
    const img = loadedImageRef.current;
    if (!canvas || !img) return;
    if (showOverlay && landmarks.length > 0) {
      drawPoseOverlay(canvas, img, landmarks);
    } else {
      const ctx = canvas.getContext("2d");
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
  }, [showOverlay, landmarks, photoUrl]);

  const handlePhotoSelect = async (file: File | null) => {
    if (!file) return;

    const validation = validatePhotoFile(file);
    if (!validation.ok) {
      setPoseError(validation.error ?? "Invalid image.");
      return;
    }

    if (photoUrl) URL.revokeObjectURL(photoUrl);
    const nextUrl = URL.createObjectURL(file);

    setPhotoUrl(nextUrl);
    setPhotoName(file.name);
    setPoseError(null);
    setPoseWarnings([]);
    setBodyProfile(null);
    setLandmarks([]);
    setTryOnPreviewUrl(null);
    setTryOnPreviewMeta(null);
    setTryOnError(null);
    setAnalyzingPose(true);

    try {
      const img = await loadImageElement(nextUrl);
      loadedImageRef.current = img;
      const analysis = await analyzeFullBodyPose(img);
      setPoseWarnings(analysis.warnings);
      setLandmarks(analysis.landmarks);
      if (!analysis.ok) {
        setPoseError(analysis.error ?? "Could not detect full body landmarks.");
      } else {
        setBodyProfile(analysis.bodyProfile);
        notify({
          title: "Body landmarks detected",
          description: `Estimated proportions ready from ${analysis.landmarks.length} pose landmarks.`,
          tone: "success",
        });
      }
    } catch (err) {
      setPoseError(err instanceof Error ? err.message : "Failed to analyze photo.");
    } finally {
      setAnalyzingPose(false);
    }
  };

  const handleDeletePhoto = () => {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    loadedImageRef.current = null;
    setPhotoUrl(null);
    setPhotoName(null);
    setPoseError(null);
    setPoseWarnings([]);
    setLandmarks([]);
    setBodyProfile(null);
    if (!useDemoModel) {
      setUseDemoModel(true);
      setTryOnPreviewUrl(null);
      setTryOnPreviewMeta(null);
      setTryOnPhase("idle");
      setTryOnError(null);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
    notify({
      title: "Photo deleted",
      description: "Your uploaded photo and pose estimate were cleared from memory.",
      tone: "info",
    });
  };

  const toggleColor = (cf: ColorFamily) => {
    setPreferredColors((prev) =>
      prev.includes(cf) ? prev.filter((c) => c !== cf) : [...prev, cf],
    );
  };

  const handleGenerateRecommendations = async () => {
    const budgetNumber = Number(budgetRupees);
    if (!Number.isFinite(budgetNumber) || budgetNumber < 100 || budgetNumber > 50000) {
      setRecError("Enter a valid budget between ₹100 and ₹50,000.");
      return;
    }

    setLoadingRecs(true);
    setRecError(null);
    try {
      const data = await apiRequest<FitVisionRecommendResult>(
        "/api/fitvision/recommend",
        {
          method: "POST",
          body: JSON.stringify({
            audience,
            bodyProfile,
            preferredFit,
            occasion,
            budgetPaise: Math.round(budgetNumber * 100),
            preferredColors,
            thirdSlotType,
          }),
        },
      );
      setRecResult(data);
      const el = document.getElementById("fitvision-recommendations");
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) {
      setRecError(
        err instanceof Error ? err.message : "Could not generate recommendations.",
      );
    } finally {
      setLoadingRecs(false);
    }
  };

  const buildOutfitBuilderHref = (rec: FitVisionOutfitRecommendation) => {
    const top = rec.items.find((i) => i.slot === "TOP");
    const bottom = rec.items.find((i) => i.slot === "BOTTOM");
    const third = rec.items.find((i) => i.slot === "THIRD");
    const params = new URLSearchParams({
      occasion: rec.occasion,
      budget: String(Math.round((Number(budgetRupees) || 4000))),
      thirdType: rec.thirdSlotType,
      title: rec.title,
    });
    if (top) params.set("top", top.slug);
    if (bottom) params.set("bottom", bottom.slug);
    if (third) params.set("third", third.slug);
    return `/builder?${params.toString()}`;
  };

  const handleAddOutfitToCart = async (rec: FitVisionOutfitRecommendation) => {
    const missingItems = rec.items.filter((item) => {
      const picked = selectedVariantByItemKey[`${rec.combinationKey}:${item.productId}`] ?? item.variantId;
      return !picked;
    });
    if (missingItems.length > 0) {
      notify({
        title: "Select a size for every item",
        description: `Choose an available size for: ${missingItems.map((m) => m.name).join(", ")}.`,
        tone: "info",
      });
      return;
    }

    setAddingOutfitKey(rec.combinationKey);
    try {
      await apiRequest("/api/cart/outfit", {
        method: "POST",
        body: JSON.stringify({
          items: rec.items.map((item) => ({
            slot: item.slot,
            variantId:
              selectedVariantByItemKey[`${rec.combinationKey}:${item.productId}`] ??
              item.variantId!,
            quantity: 1,
          })),
        }),
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["me"] }),
        queryClient.invalidateQueries({ queryKey: ["cart"] }),
      ]);
      notify({
        title: "Outfit added to cart",
        description: `${rec.items.length} in-stock pieces added with your selected sizes.`,
        tone: "success",
      });
    } catch (err) {
      notify({
        title: "Could not add outfit",
        description: err instanceof Error ? err.message : "Please try again.",
        tone: "error",
      });
    } finally {
      setAddingOutfitKey(null);
    }
  };

  const handleSelectTryOnProduct = (category: TryOnSlotCategory, productId: string) => {
    setTryOnSelections((prev) => ({ ...prev, [category]: productId }));
    setTryOnError(null);
    if (tryOnPhase !== "idle" && !generatingTryOn) {
      setTryOnPhase("idle");
    }
  };

  const handleJumpToTryOn = (productId: string) => {
    handleSelectTryOnProduct("TOP", productId);
    const el = document.getElementById("fitvision-tryon");
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleLoadOutfitInTryOn = (rec: FitVisionOutfitRecommendation) => {
    const topItem = rec.items.find((i) => i.slot === "TOP");
    const bottomItem = rec.items.find((i) => i.slot === "BOTTOM");
    const footwearItem = rec.items.find((i) => i.category === "FOOTWEAR");

    setTryOnSelections((prev) => ({
      TOP: topItem ? topItem.productId : prev.TOP,
      BOTTOM: bottomItem ? bottomItem.productId : prev.BOTTOM,
      FOOTWEAR: footwearItem ? footwearItem.productId : prev.FOOTWEAR,
    }));
    if (topItem) {
      setTryOnError(null);
      if (tryOnPhase !== "idle" && !generatingTryOn) {
        setTryOnPhase("idle");
      }
    }
    const el = document.getElementById("fitvision-tryon");
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleGenerateFullOutfitTryOn = async () => {
    if (!hasAnySelectedTryOnProduct) {
      setTryOnPhase("error");
      setTryOnError("Select at least one item (TOP, BOTTOM, or FOOTWEAR) to try on.");
      return;
    }

    const usingDemo = useDemoModel || !loadedImageRef.current || !photoUrl;
    if (!usingDemo && !thirdPartyConsent) {
      setTryOnPhase("error");
      setTryOnError(
        "Please confirm consent before sending your personal photo to a third-party public Hugging Face Space, or switch to the Built-in Demo Model.",
      );
      return;
    }
    if (!usingDemo && includesKidsTryOnProduct && !guardianConsent) {
      setTryOnPhase("error");
      setTryOnError(
        "Guardian confirmation is required before uploading a child's photo for third-party Virtual Try-On processing.",
      );
      return;
    }

    setTryOnRunMode("outfit");
    setTryOnElapsedSec(0);
    setTryOnPhase("queued");
    setTryOnError(null);
    setTryOnPreviewUrl(null);
    setTryOnPreviewMeta(null);

    try {
      const personImageDataUrl = usingDemo
        ? undefined
        : compressImageToDataUrl(loadedImageRef.current!, 1024, 0.88);

      const [topImageDataUrl, bottomImageDataUrl, footwearImageDataUrl] =
        await Promise.all([
          selectedTryOnProduct
            ? rasterizeProductImageToPng(
                selectedTryOnProduct.images[0] ?? "/products/placeholder.svg",
                768,
              )
            : Promise.resolve(undefined),
          selectedBottomProduct
            ? rasterizeProductImageToPng(
                selectedBottomProduct.images[0] ?? "/products/placeholder.svg",
                768,
              )
            : Promise.resolve(undefined),
          selectedFootwearProduct
            ? rasterizeProductImageToPng(
                selectedFootwearProduct.images[0] ?? "/products/placeholder.svg",
                768,
              )
            : Promise.resolve(undefined),
        ]);

      const res = await apiRequest<{
        imageUrl: string;
        provider: string;
        model: string;
        usedDemoModel: boolean;
        categoriesUsed: TryOnSlotCategory[];
        items: Array<{ slot: TryOnSlotCategory; productName: string }>;
      }>("/api/fitvision/tryon/outfit", {
        method: "POST",
        body: JSON.stringify({
          useDemoModel: usingDemo,
          guardianConsent: includesKidsTryOnProduct ? guardianConsent : undefined,
          ...(personImageDataUrl ? { personImageDataUrl } : {}),
          ...(selectedTryOnProduct && topImageDataUrl
            ? {
                top: {
                  productId: selectedTryOnProduct.id,
                  garmentImageDataUrl: topImageDataUrl,
                },
              }
            : {}),
          ...(selectedBottomProduct && bottomImageDataUrl
            ? {
                bottom: {
                  productId: selectedBottomProduct.id,
                  garmentImageDataUrl: bottomImageDataUrl,
                },
              }
            : {}),
          ...(selectedFootwearProduct && footwearImageDataUrl
            ? {
                footwear: {
                  productId: selectedFootwearProduct.id,
                  garmentImageDataUrl: footwearImageDataUrl,
                },
              }
            : {}),
        }),
      });

      const itemNames = res.items.map((item) => item.productName);
      setTryOnPreviewUrl(res.imageUrl);
      setTryOnPreviewMeta({
        productName: itemNames.join(", "),
        model: res.model,
        provider: res.provider,
        usedDemoModel: res.usedDemoModel,
        categoriesUsed: res.categoriesUsed,
        itemNames,
      });
      setTryOnPhase("success");
      notify({
        title: "Full outfit try-on generated",
        description: `Generated ${res.categoriesUsed.join(" + ")} preview on ${res.model}.`,
        tone: "success",
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Full outfit virtual try-on generation failed.";
      setTryOnError(message);
      if (err instanceof ApiClientError && err.code === "TRYON_QUOTA_EXHAUSTED") {
        setTryOnPhase("quota_exhausted");
      } else if (err instanceof ApiClientError && err.code === "TRYON_QUEUE_BUSY") {
        setTryOnPhase("queue_busy");
      } else {
        setTryOnPhase("error");
      }
    }
  };

  const handleGenerateTryOn = async () => {
    if (!selectedTryOnProduct) {
      setTryOnPhase("error");
      setTryOnError("Select a top garment from the catalogue to try on.");
      return;
    }

    const usingDemo = useDemoModel || !loadedImageRef.current || !photoUrl;
    if (!usingDemo && !thirdPartyConsent) {
      setTryOnPhase("error");
      setTryOnError(
        "Please confirm consent before sending your personal photo to a third-party public Hugging Face Space, or switch to the Built-in Demo Model.",
      );
      return;
    }
    if (!usingDemo && includesKidsTryOnProduct && !guardianConsent) {
      setTryOnPhase("error");
      setTryOnError(
        "Guardian confirmation is required before uploading a child's photo for third-party Virtual Try-On processing.",
      );
      return;
    }

    setTryOnRunMode("top");
    setTryOnElapsedSec(0);
    setTryOnPhase("queued");
    setTryOnError(null);
    setTryOnPreviewUrl(null);
    setTryOnPreviewMeta(null);

    try {
      const productImgUrl = selectedTryOnProduct.images[0] ?? "/products/placeholder.svg";
      const garmentImageDataUrl = await rasterizeProductImageToPng(productImgUrl, 768);
      const personImageDataUrl = usingDemo
        ? undefined
        : compressImageToDataUrl(loadedImageRef.current!, 1024, 0.88);

      const res = await apiRequest<{
        imageUrl: string;
        provider: string;
        model: string;
        productName: string;
        usedDemoModel: boolean;
      }>("/api/fitvision/tryon", {
        method: "POST",
        body: JSON.stringify({
          productId: selectedTryOnProduct.id,
          useDemoModel: usingDemo,
          guardianConsent: selectedTryOnProduct.audience === "KIDS" ? guardianConsent : undefined,
          ...(personImageDataUrl ? { personImageDataUrl } : {}),
          garmentImageDataUrl,
        }),
      });

      setTryOnPreviewUrl(res.imageUrl);
      setTryOnPreviewMeta({
        productName: res.productName,
        model: res.model,
        provider: res.provider,
        usedDemoModel: res.usedDemoModel,
        categoriesUsed: ["TOP"],
        itemNames: [res.productName],
      });
      setTryOnPhase("success");
      notify({
        title: "Try-on preview generated",
        description: `Real preview ready for ${res.productName}.`,
        tone: "success",
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Virtual try-on generation failed.";
      setTryOnError(message);
      if (err instanceof ApiClientError && err.code === "TRYON_QUOTA_EXHAUSTED") {
        setTryOnPhase("quota_exhausted");
      } else if (err instanceof ApiClientError && err.code === "TRYON_QUEUE_BUSY") {
        setTryOnPhase("queue_busy");
      } else {
        setTryOnPhase("error");
      }
    }
  };

  const currentStep = tryOnPreviewUrl
    ? 4
    : recResult?.status === "OK"
      ? 3
      : bodyProfile
        ? 2
        : 1;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <Badge tone="brand">Computer Vision · Virtual Try-On</Badge>
          <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ft-ink)]">
            FitVision AI
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[var(--ft-ink-muted)]">
            Optionally upload a full-body photo to estimate relative body proportions with MediaPipe Pose, get personalised outfits from our 48-product PostgreSQL catalogue, and preview garments with free Hugging Face ZeroGPU Virtual Try-On using the built-in demo model.
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/builder">Open Build Your Look</Link>
        </Button>
      </div>

      {/* Step progress bar */}
      <div className="ft-card p-3 sm:p-4">
        <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {STEPS.map((step) => {
            const done = currentStep > step.id;
            const active = currentStep === step.id;
            return (
              <li
                key={step.id}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-3 py-2 text-xs sm:text-sm font-medium",
                  active
                    ? "bg-[var(--ft-brand-soft)] text-[var(--ft-brand)]"
                    : done
                      ? "bg-[var(--ft-success-soft)] text-[var(--ft-success)]"
                      : "bg-[var(--ft-surface-muted)] text-[var(--ft-ink-muted)]",
                )}
              >
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current text-[11px] font-bold">
                  {step.id}
                </span>
                <span className="truncate">{step.label}</span>
              </li>
            );
          })}
        </ol>
      </div>

      {/* STEP 1 & 2 Grid */}
      <div className="grid gap-6 lg:grid-cols-[1.05fr_1fr]">
        {/* Step 1: Upload Photo & Body Profile */}
        <section className="ft-card p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[var(--ft-ink)]">
                1. Upload Full-Body Photo
              </h2>
              <p className="text-xs text-[var(--ft-ink-muted)]">
                Processed locally in your browser using MediaPipe Pose. Photos are never stored on our servers.
              </p>
            </div>
            {photoUrl ? (
              <Button variant="outline" size="sm" onClick={handleDeletePhoto}>
                <Trash2 className="h-3.5 w-3.5" />
                Delete Photo
              </Button>
            ) : null}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => void handlePhotoSelect(e.target.files?.[0] ?? null)}
          />

          {!photoUrl ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-[var(--ft-border-strong)] bg-[var(--ft-bg)] px-6 py-12 text-center hover:border-[var(--ft-brand)] transition-colors cursor-pointer"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--ft-brand-soft)] text-[var(--ft-brand)]">
                <Upload className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[var(--ft-ink)]">
                  Click to upload a full-body photograph
                </p>
                <p className="text-xs text-[var(--ft-ink-muted)]">
                  JPEG, PNG, or WebP · Max 10 MB · Front-facing, well-lit, head to toe
                </p>
              </div>
            </button>
          ) : (
            <div className="space-y-3">
              <div className="relative overflow-hidden rounded-xl border border-[var(--ft-border)] bg-[var(--ft-bg)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photoUrl}
                  alt="Uploaded full-body reference"
                  className="mx-auto max-h-[420px] w-auto object-contain"
                />
                <canvas
                  ref={canvasRef}
                  className={cn(
                    "pointer-events-none absolute inset-0 m-auto max-h-[420px] w-auto object-contain transition-opacity",
                    showOverlay ? "opacity-100" : "opacity-0",
                  )}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ft-ink-muted)]">
                <span className="truncate max-w-[200px]">{photoName}</span>
                <div className="flex items-center gap-2">
                  {landmarks.length > 0 ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setShowOverlay((v) => !v)}
                    >
                      {showOverlay ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" />
                          Hide Landmarks
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5" />
                          Show Landmarks
                        </>
                      )}
                    </Button>
                  ) : null}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Replace
                  </Button>
                </div>
              </div>
            </div>
          )}

          {analyzingPose ? (
            <div className="flex items-center gap-2 rounded-lg bg-[var(--ft-surface-muted)] px-3 py-2.5 text-xs text-[var(--ft-ink)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--ft-brand)]" />
              Running MediaPipe Pose landmark detection in browser…
            </div>
          ) : null}

          {poseError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-[#fecaca] bg-[var(--ft-danger-soft)] p-3 text-xs text-[var(--ft-danger)]"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{poseError}</span>
            </div>
          ) : null}

          {poseWarnings.length > 0 ? (
            <ul className="space-y-1 rounded-lg border border-[#fed7aa] bg-[var(--ft-warning-soft)] p-3 text-xs text-[var(--ft-warning)]">
              {poseWarnings.map((w, i) => (
                <li key={i}>• {w}</li>
              ))}
            </ul>
          ) : null}

          {bodyProfile ? (
            <div className="rounded-xl border border-[var(--ft-border)] bg-[var(--ft-bg)] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--ft-ink-muted)]">
                  Estimated Body Profile
                </p>
                <Badge tone="success">
                  <CheckCircle2 className="h-3 w-3" />
                  {bodyProfile.landmarksDetected} landmarks
                </Badge>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg bg-white border border-[var(--ft-border)] p-3">
                  <p className="text-[var(--ft-ink-subtle)]">Shoulder-to-Hip Ratio</p>
                  <p className="mt-0.5 text-lg font-bold text-[var(--ft-ink)]">
                    {bodyProfile.shoulderToHipRatio.toFixed(2)}
                  </p>
                  <p className="text-[var(--ft-ink-muted)]">
                    {FRAME_LABELS[bodyProfile.frameType]}
                  </p>
                </div>
                <div className="rounded-lg bg-white border border-[var(--ft-border)] p-3">
                  <p className="text-[var(--ft-ink-subtle)]">Torso-to-Leg Ratio</p>
                  <p className="mt-0.5 text-lg font-bold text-[var(--ft-ink)]">
                    {bodyProfile.torsoToLegRatio.toFixed(2)}
                  </p>
                  <p className="text-[var(--ft-ink-muted)]">
                    {TORSO_LABELS[bodyProfile.torsoType]}
                  </p>
                </div>
              </div>
              <p className="text-[11px] leading-relaxed text-[var(--ft-ink-subtle)]">
                {bodyProfile.disclaimer}
              </p>
            </div>
          ) : null}
        </section>

        {/* Step 2: Personalise Preferences */}
        <section className="ft-card p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="text-lg font-bold text-[var(--ft-ink)]">
              2. Personalise Your Styling
            </h2>
            <p className="text-xs text-[var(--ft-ink-muted)]">
              Combine your body proportion estimate (optional) with fit, occasion, budget, and colour preferences.
            </p>
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Choose section">
              {SHOPPABLE_AUDIENCES.map((aud) => (
                <button
                  key={aud}
                  type="button"
                  aria-pressed={audience === aud}
                  onClick={() => {
                    setAudience(aud);
                    const nextAudCatalog = catalog.filter((p) => isAudienceCompatible(p.audience, aud));
                    setTryOnSelections(buildInitialTryOnSelections(nextAudCatalog));
                    setRecResult(null);
                  }}
                  className={cn(
                    "min-h-9 rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                    audience === aud
                      ? "border-[var(--ft-brand)] bg-[var(--ft-brand)] text-white"
                      : "border-[var(--ft-border-strong)] bg-white text-[var(--ft-ink)] hover:bg-[var(--ft-surface-muted)]",
                  )}
                >
                  {AUDIENCE_LABELS[aud]} (+ Unisex)
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Preferred Fit</Label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {FIT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={preferredFit === opt.value}
                  onClick={() => setPreferredFit(opt.value)}
                  className={cn(
                    "min-h-9 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer",
                    preferredFit === opt.value
                      ? "border-[var(--ft-brand)] bg-[var(--ft-brand-soft)] text-[var(--ft-brand)]"
                      : "border-[var(--ft-border)] bg-white text-[var(--ft-ink-muted)] hover:bg-[var(--ft-surface-muted)]",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="fv-occasion">Occasion</Label>
              <SelectNative
                id="fv-occasion"
                value={occasion}
                onChange={(e) => setOccasion(e.target.value as Occasion)}
              >
                {Object.entries(OCCASION_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </SelectNative>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fv-third">Third Piece</Label>
              <SelectNative
                id="fv-third"
                value={thirdSlotType}
                onChange={(e) =>
                  setThirdSlotType(e.target.value as "ANY" | "FOOTWEAR" | "ACCESSORY")
                }
              >
                <option value="ANY">Any (Footwear or Accessory)</option>
                <option value="FOOTWEAR">Footwear</option>
                <option value="ACCESSORY">Accessory</option>
              </SelectNative>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="fv-budget">Max Budget (INR)</Label>
            <Input
              id="fv-budget"
              type="number"
              min={100}
              max={50000}
              step={100}
              value={budgetRupees}
              onChange={(e) => setBudgetRupees(e.target.value)}
            />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {BUDGET_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setBudgetRupees(String(preset))}
                  className="rounded-md border border-[var(--ft-border)] bg-[var(--ft-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--ft-ink-muted)] hover:border-[var(--ft-brand)] cursor-pointer"
                >
                  ₹{preset.toLocaleString("en-IN")}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Preferred Colours (optional)</Label>
              {preferredColors.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setPreferredColors([])}
                  className="text-[11px] font-medium text-[var(--ft-brand)] hover:underline cursor-pointer"
                >
                  Clear
                </button>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {COLOR_OPTIONS.map(([key, label]) => {
                const selected = preferredColors.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleColor(key)}
                    className={cn(
                      "min-h-8 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
                      selected
                        ? "border-[var(--ft-brand)] bg-[var(--ft-brand)] text-white"
                        : "border-[var(--ft-border)] bg-white text-[var(--ft-ink-muted)] hover:bg-[var(--ft-surface-muted)]",
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {recError ? (
            <div
              role="alert"
              className="rounded-lg border border-[#fecaca] bg-[var(--ft-danger-soft)] p-3 text-xs text-[var(--ft-danger)]"
            >
              {recError}
            </div>
          ) : null}

          <Button
            size="lg"
            className="w-full"
            onClick={() => void handleGenerateRecommendations()}
            disabled={loadingRecs}
          >
            {loadingRecs ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Generating Outfits…
              </>
            ) : (
              <>
                <Wand2 className="h-4 w-4" />
                Generate 3 Personalised Outfits
              </>
            )}
          </Button>
          {!bodyProfile ? (
            <p className="text-[11px] text-[var(--ft-ink-subtle)] text-center">
              Tip: Upload a photo in Step 1 to include pose proportion estimates, or generate directly using your preferences.
            </p>
          ) : null}
        </section>
      </div>

      {/* Step 3: Recommendations */}
      <section id="fitvision-recommendations" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold text-[var(--ft-ink)]">
              3. Personalised Outfit Recommendations
            </h2>
            <p className="text-xs text-[var(--ft-ink-muted)]">
              Generated strictly from in-stock products in PostgreSQL matching your occasion and budget.
            </p>
          </div>
          {recResult?.status === "OK" ? (
            <Badge tone="neutral">{recResult.totalFeasibleCount} valid combos found</Badge>
          ) : null}
        </div>

        {!recResult ? (
          <div className="ft-card p-8 text-center text-sm text-[var(--ft-ink-muted)]">
            Configure your preferences in Step 2 and click <strong>Generate 3 Personalised Outfits</strong>.
          </div>
        ) : recResult.status === "NO_MATCH" ? (
          <div className="ft-card p-6 space-y-2 border-[#fed7aa] bg-[var(--ft-warning-soft)]">
            <p className="text-sm font-semibold text-[var(--ft-warning)]">
              {recResult.message}
            </p>
            <ul className="text-xs text-[var(--ft-warning)] space-y-1">
              {recResult.suggestions.map((s, i) => (
                <li key={i}>• {s}</li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-3">
            {recResult.recommendations.map((rec) => {
              const topItem = rec.items.find((i) => i.slot === "TOP");
              const hasExtraSlot = rec.items.some(
                (i) => i.slot === "BOTTOM" || i.category === "FOOTWEAR",
              );

              return (
                <article key={rec.combinationKey} className="ft-card flex flex-col overflow-hidden">
                  <div className="grid grid-cols-3 gap-px bg-[var(--ft-border)]">
                    {rec.items.map((item) => (
                      <Link
                        key={item.productId}
                        href={`/products/${item.slug}`}
                        className="block bg-white"
                      >
                        <ProductImage
                          src={item.image}
                          alt={item.imageAlt}
                          className="aspect-[4/5]"
                        />
                      </Link>
                    ))}
                  </div>

                  <div className="flex flex-1 flex-col p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Badge tone={rec.rank === 1 ? "brand" : "neutral"}>
                          #{rec.rank} · {OCCASION_LABELS[rec.occasion]}
                        </Badge>
                        <h3 className="mt-1 text-sm font-bold text-[var(--ft-ink)]">
                          {rec.title}
                        </h3>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold text-[var(--ft-ink)]">
                          {formatINR(rec.totalPricePaise)}
                        </p>
                        <p className="text-[11px] text-[var(--ft-success)]">
                          {formatINR(rec.remainingBudgetPaise)} left
                        </p>
                      </div>
                    </div>

                    <ul className="space-y-2 text-xs border-t border-[var(--ft-border)] pt-2.5">
                      {rec.items.map((item) => {
                        const key = `${rec.combinationKey}:${item.productId}`;
                        const pickedVariantId = selectedVariantByItemKey[key] ?? item.variantId ?? "";
                        return (
                          <li key={item.productId} className="space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <Link
                                href={`/products/${item.slug}`}
                                className="truncate text-[var(--ft-ink)] hover:text-[var(--ft-brand)]"
                              >
                                {item.name}
                              </Link>
                              <span className="shrink-0 text-[var(--ft-ink-muted)]">
                                {formatINR(item.pricePaise)}
                              </span>
                            </div>
                            <SelectNative
                              aria-label={`Select size for ${item.name}`}
                              value={pickedVariantId}
                              onChange={(e) =>
                                setSelectedVariantByItemKey((prev) => ({
                                  ...prev,
                                  [key]: e.target.value,
                                }))
                              }
                              className="h-8 text-[11px]"
                            >
                              <option value="">Choose size ({item.availableSizes.join(", ")})</option>
                              {item.inStockVariants.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.sizeLabel === "ONE_SIZE"
                                    ? "One Size"
                                    : item.category === "FOOTWEAR"
                                      ? `UK ${v.sizeLabel}`
                                      : v.sizeLabel}{" "}
                                  ({v.stockQuantity} in stock)
                                </option>
                              ))}
                            </SelectNative>
                          </li>
                        );
                      })}
                    </ul>

                    <ul className="space-y-1 rounded-lg bg-[var(--ft-bg)] p-3 text-[11px] text-[var(--ft-ink-muted)]">
                      {rec.explanations.map((exp, idx) => (
                        <li key={idx}>• {exp}</li>
                      ))}
                    </ul>

                    <div className="mt-auto space-y-2 pt-2">
                      <div className="grid grid-cols-2 gap-2">
                        <Button variant="primary" size="sm" asChild>
                          <Link href={buildOutfitBuilderHref(rec)}>
                            <ExternalLink className="h-3.5 w-3.5" />
                            Build Look
                          </Link>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={addingOutfitKey === rec.combinationKey}
                          onClick={() => void handleAddOutfitToCart(rec)}
                        >
                          {addingOutfitKey === rec.combinationKey ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <ShoppingBag className="h-3.5 w-3.5" />
                          )}
                          Add to Cart
                        </Button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {topItem ? (
                          <button
                            type="button"
                            onClick={() => handleJumpToTryOn(topItem.productId)}
                            className="flex-1 rounded-md border border-[var(--ft-border)] px-2 py-1 text-[11px] font-medium text-[var(--ft-ink-muted)] hover:border-[var(--ft-brand)] hover:text-[var(--ft-brand)] cursor-pointer"
                          >
                            Try On Top
                          </button>
                        ) : null}
                        {hasExtraSlot ? (
                          <button
                            type="button"
                            onClick={() => handleLoadOutfitInTryOn(rec)}
                            className="flex-1 rounded-md border border-[var(--ft-border)] px-2 py-1 text-[11px] font-medium text-[var(--ft-ink-muted)] hover:border-[var(--ft-brand)] hover:text-[var(--ft-brand)] cursor-pointer"
                          >
                            Load in Try-On
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Step 4: AI Virtual Try-On */}
      <section id="fitvision-tryon" className="ft-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[var(--ft-ink)]">
              4. AI Virtual Try-On
            </h2>
            <p className="text-xs text-[var(--ft-ink-muted)]">
              No upload required — uses the built-in full-body demo model with real catalogue items on free Hugging Face ZeroGPU Spaces ({tryOnStatus.outfitSpaceId} for full outfit, {tryOnStatus.spaceId} for TOP-only).
            </p>
          </div>
          <Badge tone="success">
            {tryOnStatus.outfitSpaceId} · Free ZeroGPU
          </Badge>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
          {/* Product selector */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label>Model Source</Label>
              <div className="flex gap-1">
                <button
                  type="button"
                  aria-pressed={useDemoModel || !photoUrl}
                  onClick={() => {
                    setUseDemoModel(true);
                    setTryOnError(null);
                  }}
                  className={cn(
                    "min-h-9 rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer",
                    useDemoModel || !photoUrl
                      ? "bg-[var(--ft-ink)] text-white"
                      : "bg-[var(--ft-surface-muted)] text-[var(--ft-ink-muted)]",
                  )}
                >
                  Built-in Demo Model
                </button>
                <button
                  type="button"
                  aria-pressed={!useDemoModel && Boolean(photoUrl)}
                  disabled={!photoUrl}
                  onClick={() => {
                    setUseDemoModel(false);
                    setTryOnError(null);
                  }}
                  className={cn(
                    "min-h-9 rounded-md px-2.5 py-1 text-[11px] font-medium",
                    !photoUrl
                      ? "bg-[var(--ft-surface-muted)] text-[var(--ft-ink-subtle)] opacity-60 cursor-not-allowed"
                      : !useDemoModel
                        ? "bg-[var(--ft-ink)] text-white cursor-pointer"
                        : "bg-[var(--ft-surface-muted)] text-[var(--ft-ink-muted)] cursor-pointer",
                  )}
                  title={!photoUrl ? "Upload a photo in Step 1 to enable" : undefined}
                >
                  My Uploaded Photo
                </button>
              </div>
            </div>

            <TryOnOutfitSelector
              productsByCategory={tryOnProductsByCategory}
              selections={tryOnSelections}
              topSpaceId={tryOnStatus.spaceId}
              outfitSpaceId={tryOnStatus.outfitSpaceId}
              onSelect={handleSelectTryOnProduct}
            />

            {!useDemoModel && photoUrl ? (
              <div className="space-y-2">
                <label className="flex items-start gap-2 rounded-lg border border-[#fed7aa] bg-[var(--ft-warning-soft)] p-3 text-[11px] text-[var(--ft-ink)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={thirdPartyConsent}
                    onChange={(e) => setThirdPartyConsent(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[var(--ft-brand)]"
                  />
                  <span>
                    <strong>Third-party photo consent:</strong> I understand my uploaded photo will be sent to a public community Hugging Face ZeroGPU Space ({tryOnStatus.outfitSpaceId} / {tryOnStatus.spaceId}) for non-commercial demo processing with no commercial SLA or DPA.
                  </span>
                </label>

                {includesKidsTryOnProduct ? (
                  <label className="flex items-start gap-2 rounded-lg border border-[#fecaca] bg-[var(--ft-danger-soft)] p-3 text-[11px] text-[var(--ft-danger)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={guardianConsent}
                      onChange={(e) => setGuardianConsent(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-[var(--ft-brand)]"
                    />
                    <span>
                      <strong>Guardian confirmation required (Kids):</strong> I confirm I am the parent or legal guardian of the child in this photo and consent to third-party Hugging Face demo processing for virtual try-on.
                    </span>
                  </label>
                ) : null}
              </div>
            ) : null}

            <div className="space-y-2">
              <Button
                size="lg"
                className="w-full"
                disabled={generatingTryOn || !hasAnySelectedTryOnProduct}
                onClick={() => void handleGenerateFullOutfitTryOn()}
              >
                {generatingTryOn && tryOnRunMode === "outfit" ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {tryOnPhase === "queued"
                      ? `Connecting to FastFit ZeroGPU… (${tryOnElapsedSec}s)`
                      : `Generating full outfit… (${tryOnElapsedSec}s)`}
                  </>
                ) : (
                  <>
                    <Wand2 className="h-4 w-4" />
                    Generate Full Outfit Try-On
                  </>
                )}
              </Button>

              {selectedTryOnProduct ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  disabled={generatingTryOn}
                  onClick={() => void handleGenerateTryOn()}
                >
                  {generatingTryOn && tryOnRunMode === "top" ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      {tryOnPhase === "queued"
                        ? `Connecting to IDM-VTON… (${tryOnElapsedSec}s)`
                        : `Generating TOP… (${tryOnElapsedSec}s)`}
                    </>
                  ) : (
                    <>Try On TOP Only ({tryOnStatus.spaceId})</>
                  )}
                </Button>
              ) : null}
            </div>

            {tryOnPhase === "quota_exhausted" && tryOnError ? (
              <div
                role="alert"
                className="rounded-lg border border-[#fed7aa] bg-[var(--ft-warning-soft)] p-3 text-xs text-[var(--ft-warning)] space-y-2"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-semibold">Daily Free ZeroGPU Quota Exhausted</p>
                    <p>{tryOnError}</p>
                  </div>
                </div>
              </div>
            ) : null}

            {tryOnPhase === "queue_busy" && tryOnError ? (
              <div
                role="alert"
                className="rounded-lg border border-[#fed7aa] bg-[var(--ft-warning-soft)] p-3 text-xs text-[var(--ft-warning)] space-y-2"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-semibold">Hugging Face Space Queue Busy</p>
                    <p>{tryOnError}</p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    void (tryOnRunMode === "outfit"
                      ? handleGenerateFullOutfitTryOn()
                      : handleGenerateTryOn())
                  }
                >
                  Retry Generation
                </Button>
              </div>
            ) : null}

            {tryOnPhase === "error" && tryOnError ? (
              <div
                role="alert"
                className="rounded-lg border border-[#fecaca] bg-[var(--ft-danger-soft)] p-3 text-xs text-[var(--ft-danger)] space-y-2"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-semibold">Virtual Try-On Failed</p>
                    <p>{tryOnError}</p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    void (tryOnRunMode === "outfit"
                      ? handleGenerateFullOutfitTryOn()
                      : handleGenerateTryOn())
                  }
                >
                  Try Again
                </Button>
              </div>
            ) : null}
          </div>

          {/* Side-by-side Model vs Generated Preview */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl border border-[var(--ft-border)] bg-[var(--ft-bg)] p-3 flex flex-col">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ft-ink-subtle)] mb-2">
                {useDemoModel || !photoUrl ? "Built-in Demo Model" : "Original Uploaded Photo"}
              </p>
              <div className="flex-1 flex items-center justify-center min-h-[260px] rounded-lg bg-white border border-[var(--ft-border)] overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activePersonPreviewUrl}
                  alt={
                    useDemoModel || !photoUrl
                      ? "Built-in full-body demo person for virtual try-on"
                      : "Original uploaded person"
                  }
                  className="max-h-[340px] w-auto object-contain"
                />
              </div>
            </div>

            <div className="rounded-xl border border-[var(--ft-border)] bg-[var(--ft-bg)] p-3 flex flex-col">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ft-ink-subtle)] mb-2">
                Generated Try-On Preview
              </p>
              <div className="flex-1 flex items-center justify-center min-h-[260px] rounded-lg bg-white border border-[var(--ft-border)] overflow-hidden">
                {generatingTryOn ? (
                  <div className="flex flex-col items-center gap-2 text-xs text-[var(--ft-ink-muted)] px-4 text-center">
                    <Loader2 className="h-6 w-6 animate-spin text-[var(--ft-brand)]" />
                    <p className="font-semibold text-[var(--ft-ink)]">
                      {tryOnPhase === "queued"
                        ? "Joining Hugging Face ZeroGPU queue…"
                        : "Waiting in queue / generating preview…"}
                    </p>
                    <p>
                      Elapsed: {tryOnElapsedSec}s · Free ZeroGPU generation typically takes 20–60 seconds.
                    </p>
                  </div>
                ) : tryOnPreviewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={tryOnPreviewUrl}
                    alt={
                      tryOnPreviewMeta
                        ? `AI virtual try-on wearing ${tryOnPreviewMeta.productName}`
                        : "Generated virtual try-on preview"
                    }
                    className="max-h-[340px] w-auto object-contain"
                  />
                ) : (
                  <p className="px-4 text-center text-xs text-[var(--ft-ink-subtle)]">
                    No generated preview yet. Select a garment and click Generate Virtual Try-On.
                  </p>
                )}
              </div>
              {tryOnPreviewMeta ? (
                <p className="mt-2 text-[11px] text-[var(--ft-ink-muted)]">
                  {tryOnPreviewMeta.categoriesUsed.join(" + ")} preview generated by{" "}
                  {tryOnPreviewMeta.model} ({tryOnPreviewMeta.provider}) using{" "}
                  {tryOnPreviewMeta.usedDemoModel ? "built-in demo model" : "uploaded photo"} for{" "}
                  {tryOnPreviewMeta.productName}.
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
