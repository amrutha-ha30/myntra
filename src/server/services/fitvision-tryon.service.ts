import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { Client } from "@gradio/client";
import { AppError } from "@/lib/api-response";
import type { ProductCategory } from "@/types";

export type TryOnProvider = "huggingface-zerogpu";
export type OutfitTryOnSlot = "TOP" | "BOTTOM" | "FOOTWEAR";

export interface TryOnStatusDTO {
  configured: boolean;
  provider: TryOnProvider;
  model: string;
  spaceId: string;
  outfitModel: string;
  outfitSpaceId: string;
  supportedCategories: OutfitTryOnSlot[];
  hasToken: boolean;
  demoModelUrl: string;
  requiredEnvVars: string[];
  message: string;
}

export interface TryOnGenerateInput {
  useDemoModel?: boolean;
  personImageDataUrl?: string;
  garmentImageDataUrl: string;
  garmentDescription: string;
  productCategory: ProductCategory;
}

export interface TryOnGenerateResult {
  imageUrl: string;
  provider: TryOnProvider;
  model: string;
  spaceId: string;
  usedDemoModel: boolean;
  categoryUsed: "upper_body";
}

export interface OutfitTryOnGenerateInput {
  useDemoModel?: boolean;
  personImageDataUrl?: string;
  topImageDataUrl?: string;
  bottomImageDataUrl?: string;
  footwearImageDataUrl?: string;
}

export interface OutfitTryOnGenerateResult {
  imageUrl: string;
  provider: TryOnProvider;
  model: string;
  spaceId: string;
  usedDemoModel: boolean;
  categoriesUsed: OutfitTryOnSlot[];
  providerStatus: string;
}

const DEFAULT_HF_SPACE = "yisol/IDM-VTON";
const DEFAULT_OUTFIT_HF_SPACE = "amna-mumtaz/fastfit";
const DEMO_MODEL_PUBLIC_URL = "/demo/virtual-tryon-model.png";
const DEMO_MODEL_DISK_PATH = path.join(
  process.cwd(),
  "public",
  "demo",
  "virtual-tryon-model.png",
);
const DATA_URL_RE = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/;

export function getTryOnSpaceId(): string {
  return process.env.HF_TRYON_SPACE?.trim() || DEFAULT_HF_SPACE;
}

export function getOutfitTryOnSpaceId(): string {
  return process.env.HF_OUTFIT_TRYON_SPACE?.trim() || DEFAULT_OUTFIT_HF_SPACE;
}

function getHfToken(): string | undefined {
  const token = process.env.HF_TOKEN?.trim();
  return token ? token : undefined;
}

export function getTryOnConfigStatus(): TryOnStatusDTO {
  const spaceId = getTryOnSpaceId();
  const outfitSpaceId = getOutfitTryOnSpaceId();
  const hasToken = Boolean(getHfToken());
  return {
    configured: true,
    provider: "huggingface-zerogpu",
    model: `IDM-VTON (${spaceId})`,
    spaceId,
    outfitModel: `FastFit-MR-1024 (${outfitSpaceId})`,
    outfitSpaceId,
    supportedCategories: ["TOP", "BOTTOM", "FOOTWEAR"],
    hasToken,
    demoModelUrl: DEMO_MODEL_PUBLIC_URL,
    requiredEnvVars: ["HF_TOKEN (optional free read token for higher ZeroGPU quota)"],
    message: hasToken
      ? `Free Hugging Face ZeroGPU Spaces (${outfitSpaceId} for full outfit, ${spaceId} for TOP-only) are ready with a server-side HF token.`
      : `Free Hugging Face ZeroGPU Spaces (${outfitSpaceId} for full outfit, ${spaceId} for TOP-only) are ready (anonymous mode). Add a free HF_TOKEN in .env for higher daily ZeroGPU quota.`,
  };
}

function dataUrlToBlob(dataUrl: string, label: string): Blob {
  const match = DATA_URL_RE.exec(dataUrl);
  if (!match) {
    throw new AppError(
      label === "person" ? "INVALID_IMAGE" : "INVALID_GARMENT_IMAGE",
      `${label === "person" ? "Person photo" : "Garment reference image"} must be a valid JPEG, PNG, or WebP data URI.`,
      400,
    );
  }
  const subtype = match[1] === "jpg" ? "jpeg" : match[1];
  const buffer = Buffer.from(match[2] ?? "", "base64");
  if (buffer.length === 0) {
    throw new AppError(
      label === "person" ? "INVALID_IMAGE" : "INVALID_GARMENT_IMAGE",
      `${label === "person" ? "Person photo" : "Garment reference image"} appears to be empty.`,
      400,
    );
  }
  return new Blob([buffer], { type: `image/${subtype}` });
}

async function loadDemoModelBlob(): Promise<Blob> {
  try {
    const buffer = await readFile(DEMO_MODEL_DISK_PATH);
    return new Blob([buffer], { type: "image/png" });
  } catch {
    throw new AppError(
      "DEMO_MODEL_MISSING",
      "Built-in demo model image (public/demo/virtual-tryon-model.png) could not be loaded on the server.",
      500,
    );
  }
}

function extractGradioErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  if (err && typeof err === "object") {
    const obj = err as Record<string, unknown>;
    if (typeof obj.message === "string") return obj.message;
    if (typeof obj.title === "string") return obj.title;
  }
  return "Unknown error from Hugging Face ZeroGPU Space.";
}

function mapProviderError(err: unknown, spaceId: string): AppError {
  if (err instanceof AppError) return err;

  const raw = extractGradioErrorMessage(err);
  const msg = raw.trim();

  if (
    /quota|exceeded your.*gpu|free gpu quota|daily.*limit|gpu quota|rate limit|too many requests|\b429\b/i.test(
      msg,
    )
  ) {
    return new AppError(
      "TRYON_QUOTA_EXHAUSTED",
      `Daily free Hugging Face ZeroGPU quota exhausted for ${spaceId}. ZeroGPU resets daily—please try again later${
        getHfToken() ? "." : " or add a free HF_TOKEN to your server .env for higher daily quota."
      }`,
      429,
    );
  }

  if (
    /queue|busy|overload|timeout|timed out|aborted|sleeping|paused|building|\b503\b|\b504\b/i.test(
      msg,
    )
  ) {
    return new AppError(
      "TRYON_QUEUE_BUSY",
      `The free Hugging Face ZeroGPU Space (${spaceId}) is currently queued, busy, or timed out. Please retry in a moment. (${msg.slice(0, 180)})`,
      503,
    );
  }

  if (/\b401\b|\b403\b|unauthorized|invalid token|authentication|forbidden/i.test(msg)) {
    return new AppError(
      "TRYON_AUTH_ERROR",
      `Hugging Face rejected the request for ${spaceId}. Verify your server-side HF_TOKEN is a valid read token.`,
      502,
    );
  }

  return new AppError(
    "TRYON_PROVIDER_ERROR",
    `Hugging Face ZeroGPU (${spaceId}) failed: ${msg.slice(0, 220)}`,
    502,
  );
}

interface GradioFileLike {
  url?: string;
  path?: string;
}

export async function generateVirtualTryOn(
  input: TryOnGenerateInput,
): Promise<TryOnGenerateResult> {
  if (input.productCategory !== "TOP") {
    throw new AppError(
      "UNSUPPORTED_CATEGORY",
      "The free Hugging Face yisol/IDM-VTON ZeroGPU Space auto-masks upper-body garments only. Select a TOP product to generate a real try-on preview.",
      400,
    );
  }

  const useDemoModel = input.useDemoModel !== false || !input.personImageDataUrl;
  const personBlob = useDemoModel
    ? await loadDemoModelBlob()
    : dataUrlToBlob(input.personImageDataUrl!, "person");
  const garmentBlob = dataUrlToBlob(input.garmentImageDataUrl, "garment");

  const spaceId = getTryOnSpaceId();
  const token = getHfToken();

  try {
    const client = await Client.connect(
      spaceId,
      token ? { token: token as `hf_${string}` } : {},
    );

    const prediction = await client.predict("/tryon", {
      dict: {
        background: personBlob,
        layers: [],
        composite: null,
      },
      garm_img: garmentBlob,
      garment_des: input.garmentDescription,
      is_checked: true,
      is_checked_crop: false,
      denoise_steps: 25,
      seed: 42,
    });

    const data = Array.isArray(prediction?.data) ? prediction.data : [];
    const firstOutput = data[0] as string | GradioFileLike | undefined;
    const outputUrl =
      typeof firstOutput === "string"
        ? firstOutput
        : firstOutput && typeof firstOutput === "object"
          ? firstOutput.url
          : undefined;

    if (!outputUrl) {
      throw new AppError(
        "TRYON_EMPTY_OUTPUT",
        `Hugging Face ZeroGPU (${spaceId}) completed without returning a generated image URL.`,
        502,
      );
    }

    // Download the signed HF Space file server-side and return as a self-contained data URI
    // so the browser never hits CORS or expiring signed-URL issues.
    const imageRes = await fetch(outputUrl, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      signal: AbortSignal.timeout(45_000),
    });

    if (!imageRes.ok) {
      throw new AppError(
        "TRYON_PROVIDER_ERROR",
        `Failed to fetch generated image from ${spaceId} (HTTP ${imageRes.status}).`,
        502,
      );
    }

    const contentType = imageRes.headers.get("content-type") || "image/png";
    const mime = contentType.split(";")[0]?.trim() || "image/png";
    const imageBuffer = Buffer.from(await imageRes.arrayBuffer());
    if (imageBuffer.length === 0) {
      throw new AppError(
        "TRYON_EMPTY_OUTPUT",
        `Generated image downloaded from ${spaceId} was empty.`,
        502,
      );
    }

    return {
      imageUrl: `data:${mime};base64,${imageBuffer.toString("base64")}`,
      provider: "huggingface-zerogpu",
      model: `IDM-VTON (${spaceId})`,
      spaceId,
      usedDemoModel: useDemoModel,
      categoryUsed: "upper_body",
    };
  } catch (err) {
    throw mapProviderError(err, spaceId);
  }
}

export interface OutfitTryOnDeps {
  connectClient?: typeof Client.connect;
  fetchImpl?: typeof fetch;
  loadDemoPerson?: () => Promise<Blob>;
}

/**
 * Generates a single cohesive full-outfit virtual try-on image using the free
 * open-source FastFit-MR-1024 Hugging Face ZeroGPU Space (`amna-mumtaz/fastfit`).
 * Supports TOP, BOTTOM, and FOOTWEAR independently or all three together in one
 * diffusion pass with DWPose + DensePose + SCHP parsing guidance.
 */
export async function generateOutfitVirtualTryOn(
  input: OutfitTryOnGenerateInput,
  deps: OutfitTryOnDeps = {},
): Promise<OutfitTryOnGenerateResult> {
  const categoriesUsed: OutfitTryOnSlot[] = [];
  if (input.topImageDataUrl) categoriesUsed.push("TOP");
  if (input.bottomImageDataUrl) categoriesUsed.push("BOTTOM");
  if (input.footwearImageDataUrl) categoriesUsed.push("FOOTWEAR");

  if (categoriesUsed.length === 0) {
    throw new AppError(
      "NO_GARMENT_SELECTED",
      "Select at least one product (TOP, BOTTOM, or FOOTWEAR) to generate a try-on.",
      400,
    );
  }

  const useDemoModel = input.useDemoModel !== false || !input.personImageDataUrl;
  const loadDemo = deps.loadDemoPerson ?? loadDemoModelBlob;
  const fetchImpl = deps.fetchImpl ?? fetch;

  const personBlob = useDemoModel
    ? await loadDemo()
    : dataUrlToBlob(input.personImageDataUrl!, "person");
  const upperBlob = input.topImageDataUrl
    ? dataUrlToBlob(input.topImageDataUrl, "garment")
    : null;
  const lowerBlob = input.bottomImageDataUrl
    ? dataUrlToBlob(input.bottomImageDataUrl, "garment")
    : null;
  const shoeBlob = input.footwearImageDataUrl
    ? dataUrlToBlob(input.footwearImageDataUrl, "garment")
    : null;

  const spaceId = getOutfitTryOnSpaceId();
  const token = getHfToken();
  const connectOptions = token ? { token: token as `hf_${string}` } : {};

  try {
    // Call Client.connect directly as a static method (never detached),
    // because @gradio/client executes `new this(app_reference, options)`.
    const client = deps.connectClient
      ? await deps.connectClient(spaceId, connectOptions)
      : await Client.connect(spaceId, connectOptions);

    const prediction = await client.predict("/generate", {
      person_img: personBlob,
      upper_img: upperBlob,
      lower_img: lowerBlob,
      dress_img: null,
      shoe_img: shoeBlob,
      bag_img: null,
      ref_height: 512,
      num_inference_steps: 25,
      guidance_scale: 2.5,
      use_square_mask: false,
      seed: 42,
      enable_pose: true,
    });

    const data = Array.isArray(prediction?.data) ? prediction.data : [];
    const firstOutput = data[0] as string | GradioFileLike | null | undefined;
    const providerStatus = typeof data[1] === "string" ? data[1] : "";

    const outputUrl =
      typeof firstOutput === "string"
        ? firstOutput
        : firstOutput && typeof firstOutput === "object"
          ? firstOutput.url
          : undefined;

    if (!outputUrl) {
      const detail = providerStatus
        ? ` Space status: ${providerStatus.slice(0, 180)}`
        : "";
      throw new AppError(
        "TRYON_EMPTY_OUTPUT",
        `Hugging Face ZeroGPU (${spaceId}) completed without returning a generated image.${detail}`,
        502,
      );
    }

    // Download the signed HF Space file server-side and return as a self-contained data URI
    // so the browser never hits CORS or expiring signed-URL issues.
    const imageRes = await fetchImpl(outputUrl, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      signal: AbortSignal.timeout(45_000),
    });

    if (!imageRes.ok) {
      throw new AppError(
        "TRYON_PROVIDER_ERROR",
        `Failed to fetch generated outfit image from ${spaceId} (HTTP ${imageRes.status}).`,
        502,
      );
    }

    const contentType = imageRes.headers.get("content-type") || "image/png";
    const mime = contentType.split(";")[0]?.trim() || "image/png";
    const imageBuffer = Buffer.from(await imageRes.arrayBuffer());
    if (imageBuffer.length === 0) {
      throw new AppError(
        "TRYON_EMPTY_OUTPUT",
        `Generated outfit image downloaded from ${spaceId} was empty.`,
        502,
      );
    }

    return {
      imageUrl: `data:${mime};base64,${imageBuffer.toString("base64")}`,
      provider: "huggingface-zerogpu",
      model: `FastFit-MR-1024 (${spaceId})`,
      spaceId,
      usedDemoModel: useDemoModel,
      categoriesUsed,
      providerStatus,
    };
  } catch (err) {
    throw mapProviderError(err, spaceId);
  }
}
