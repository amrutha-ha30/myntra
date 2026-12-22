"use client";

import type { BodyProfileEstimate } from "@/server/domain/fitvision-engine";

export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MIN_IMAGE_WIDTH = 200;
export const MIN_IMAGE_HEIGHT = 300;

export interface PhotoValidationResult {
  ok: boolean;
  error?: string;
  width?: number;
  height?: number;
  warnings?: string[];
}

export interface PoseLandmarkPoint {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export interface PoseAnalysisResult {
  ok: boolean;
  error?: string;
  warnings: string[];
  bodyProfile: BodyProfileEstimate | null;
  landmarks: PoseLandmarkPoint[];
  modelUsed: string;
}

const MEDIAPIPE_WASM_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm";
const MEDIAPIPE_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

// Standard upper/lower body skeleton connections for optional visual verification overlay
const POSE_CONNECTIONS: Array<[number, number]> = [
  [11, 12], // shoulders
  [11, 13], [13, 15], // left arm
  [12, 14], [14, 16], // right arm
  [11, 23], [12, 24], // torso sides
  [23, 24], // hips
  [23, 25], [25, 27], // left leg
  [24, 26], [26, 28], // right leg
];

const KEY_LANDMARK_INDICES = {
  nose: 0,
  leftShoulder: 11,
  rightShoulder: 12,
  leftHip: 23,
  rightHip: 24,
  leftKnee: 25,
  rightKnee: 26,
  leftAnkle: 27,
  rightAnkle: 28,
} as const;

export function validatePhotoFile(file: File): PhotoValidationResult {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_TYPES)[number])) {
    return {
      ok: false,
      error: "Please upload a JPEG, PNG, or WebP photograph.",
    };
  }
  if (file.size === 0) {
    return {
      ok: false,
      error: "The selected file appears to be empty.",
    };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return {
      ok: false,
      error: "Image is larger than 10 MB. Please upload a smaller photograph.",
    };
  }
  return { ok: true };
}

export async function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not decode the uploaded image."));
    img.src = src;
  });
}

export function validateImageQuality(img: HTMLImageElement): PhotoValidationResult {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const warnings: string[] = [];

  if (w < MIN_IMAGE_WIDTH || h < MIN_IMAGE_HEIGHT) {
    return {
      ok: false,
      error: `Image resolution is too low (${w}×${h}px). Please upload a clearer photo at least ${MIN_IMAGE_WIDTH}×${MIN_IMAGE_HEIGHT}px.`,
      width: w,
      height: h,
    };
  }

  if (w > h * 1.4) {
    warnings.push(
      "Landscape photo detected. A vertical (portrait) full-body photo usually gives more reliable pose detection.",
    );
  }

  // Check average luminance on a tiny canvas to flag very dark/overexposed photos
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(img, 0, 0, 64, 64);
      const { data } = ctx.getImageData(0, 0, 64, 64);
      let total = 0;
      for (let i = 0; i < data.length; i += 4) {
        total += 0.299 * (data[i] ?? 0) + 0.587 * (data[i + 1] ?? 0) + 0.114 * (data[i + 2] ?? 0);
      }
      const avg = total / (data.length / 4);
      if (avg < 35) {
        warnings.push("This photo appears quite dark. Better lighting improves landmark detection.");
      } else if (avg > 235) {
        warnings.push("This photo appears overexposed. Even lighting improves landmark detection.");
      }
    }
  } catch {
    // Ignore canvas readback failures silently
  }

  return { ok: true, width: w, height: h, warnings };
}

type PoseLandmarkerInstance = {
  detect: (image: HTMLImageElement) => { landmarks: PoseLandmarkPoint[][] };
  close: () => void;
};

let cachedLandmarker: PoseLandmarkerInstance | null = null;
let loadingLandmarker: Promise<PoseLandmarkerInstance> | null = null;

async function getPoseLandmarker(): Promise<PoseLandmarkerInstance> {
  if (cachedLandmarker) return cachedLandmarker;
  if (loadingLandmarker) return loadingLandmarker;

  loadingLandmarker = (async () => {
    const vision = await import("@mediapipe/tasks-vision");
    const filesetResolver = await vision.FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
    try {
      const lm = await vision.PoseLandmarker.createFromOptions(filesetResolver, {
        baseOptions: {
          modelAssetPath: MEDIAPIPE_MODEL_URL,
          delegate: "GPU",
        },
        runningMode: "IMAGE",
        numPoses: 1,
        minPoseDetectionConfidence: 0.45,
        minPosePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      });
      cachedLandmarker = lm as unknown as PoseLandmarkerInstance;
      return cachedLandmarker;
    } catch {
      // Fallback cleanly to CPU delegate if WebGL/GPU unavailable
      const lm = await vision.PoseLandmarker.createFromOptions(filesetResolver, {
        baseOptions: {
          modelAssetPath: MEDIAPIPE_MODEL_URL,
          delegate: "CPU",
        },
        runningMode: "IMAGE",
        numPoses: 1,
        minPoseDetectionConfidence: 0.45,
        minPosePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      });
      cachedLandmarker = lm as unknown as PoseLandmarkerInstance;
      return cachedLandmarker;
    }
  })();

  try {
    return await loadingLandmarker;
  } catch (err) {
    loadingLandmarker = null;
    throw err;
  }
}

function dist(
  a: PoseLandmarkPoint,
  b: PoseLandmarkPoint,
  aspectW: number,
  aspectH: number,
): number {
  const dx = (a.x - b.x) * aspectW;
  const dy = (a.y - b.y) * aspectH;
  return Math.hypot(dx, dy);
}

function midpoint(a: PoseLandmarkPoint, b: PoseLandmarkPoint): PoseLandmarkPoint {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    z: (a.z + b.z) / 2,
    visibility: Math.min(a.visibility ?? 0, b.visibility ?? 0),
  };
}

export async function analyzeFullBodyPose(
  img: HTMLImageElement,
): Promise<PoseAnalysisResult> {
  const quality = validateImageQuality(img);
  if (!quality.ok) {
    return {
      ok: false,
      error: quality.error,
      warnings: quality.warnings ?? [],
      bodyProfile: null,
      landmarks: [],
      modelUsed: "MediaPipe Pose Landmarker (lite)",
    };
  }

  let result: { landmarks: PoseLandmarkPoint[][] };
  try {
    const landmarker = await getPoseLandmarker();
    result = landmarker.detect(img);
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Pose model could not load or run: ${err.message}. Check your internet connection for MediaPipe model weights, or continue by entering your style preferences manually.`
          : "Pose model could not run. You can continue by entering your style preferences manually.",
      warnings: quality.warnings ?? [],
      bodyProfile: null,
      landmarks: [],
      modelUsed: "MediaPipe Pose Landmarker (lite)",
    };
  }

  const landmarks = result.landmarks?.[0];
  if (!landmarks || landmarks.length < 29) {
    return {
      ok: false,
      error:
        "No person was clearly detected in this photo. Please upload a well-lit, front-facing full-body photograph.",
      warnings: quality.warnings ?? [],
      bodyProfile: null,
      landmarks: [],
      modelUsed: "MediaPipe Pose Landmarker (lite)",
    };
  }

  const nose = landmarks[KEY_LANDMARK_INDICES.nose];
  const ls = landmarks[KEY_LANDMARK_INDICES.leftShoulder];
  const rs = landmarks[KEY_LANDMARK_INDICES.rightShoulder];
  const lh = landmarks[KEY_LANDMARK_INDICES.leftHip];
  const rh = landmarks[KEY_LANDMARK_INDICES.rightHip];
  const lk = landmarks[KEY_LANDMARK_INDICES.leftKnee];
  const rk = landmarks[KEY_LANDMARK_INDICES.rightKnee];
  const la = landmarks[KEY_LANDMARK_INDICES.leftAnkle];
  const ra = landmarks[KEY_LANDMARK_INDICES.rightAnkle];

  if (!nose || !ls || !rs || !lh || !rh || !lk || !rk || !la || !ra) {
    return {
      ok: false,
      error:
        "Key body landmarks could not be read reliably. Please upload a clearer full-body photo.",
      warnings: quality.warnings ?? [],
      bodyProfile: null,
      landmarks,
      modelUsed: "MediaPipe Pose Landmarker (lite)",
    };
  }

  const keyVis = [nose, ls, rs, lh, rh, lk, rk, la, ra].map((p) => p.visibility ?? 0);
  const avgVis = keyVis.reduce((s, v) => s + v, 0) / keyVis.length;

  const upperOk = (ls.visibility ?? 0) >= 0.45 && (rs.visibility ?? 0) >= 0.45;
  const hipsOk = (lh.visibility ?? 0) >= 0.4 && (rh.visibility ?? 0) >= 0.4;
  const legsOk =
    Math.max(lk.visibility ?? 0, rk.visibility ?? 0) >= 0.35 &&
    Math.max(la.visibility ?? 0, ra.visibility ?? 0) >= 0.3;

  const warnings = [...(quality.warnings ?? [])];

  if (!upperOk || !hipsOk) {
    return {
      ok: false,
      error:
        "Shoulders and hips are not clearly visible. Step back slightly and face the camera straight on so your full body is framed.",
      warnings,
      bodyProfile: null,
      landmarks,
      modelUsed: "MediaPipe Pose Landmarker (lite)",
    };
  }

  if (!legsOk) {
    warnings.push(
      "Lower legs/ankles are partially obscured. Torso-to-leg ratio is an approximate estimate; a head-to-toe photo works best.",
    );
  }

  const w = img.naturalWidth;
  const h = img.naturalHeight;

  const shoulderWidth = dist(ls, rs, w, h);
  const hipWidth = Math.max(1e-4, dist(lh, rh, w, h));
  const shoulderMid = midpoint(ls, rs);
  const hipMid = midpoint(lh, rh);
  const ankleMid = midpoint(la, ra);

  const torsoLen = Math.max(1e-4, dist(shoulderMid, hipMid, w, h));
  const legLen = Math.max(1e-4, dist(hipMid, ankleMid, w, h));

  const shoulderToHipRatio = Math.max(0.5, Math.min(2.2, Number((shoulderWidth / hipWidth).toFixed(2))));
  const torsoToLegRatio = Math.max(0.4, Math.min(1.8, Number((torsoLen / legLen).toFixed(2))));

  const frameType =
    shoulderToHipRatio >= 1.15
      ? "BROAD_SHOULDERS"
      : shoulderToHipRatio <= 0.92
        ? "LOWER_EMPHASIS"
        : "BALANCED";

  const torsoType =
    torsoToLegRatio >= 0.88
      ? "LONG_TORSO"
      : torsoToLegRatio <= 0.72
        ? "LONG_LEGS"
        : "BALANCED_PROPORTIONS";

  return {
    ok: true,
    warnings,
    landmarks,
    modelUsed: "MediaPipe Pose Landmarker (lite)",
    bodyProfile: {
      shoulderToHipRatio,
      torsoToLegRatio,
      frameType,
      torsoType,
      fullBodyScore: Number(avgVis.toFixed(2)),
      landmarksDetected: landmarks.length,
      disclaimer:
        "These relative ratios are visual estimates from a 2D photograph and pose landmarks. They are not exact body measurements, medically accurate values, or fit guarantees.",
    },
  };
}

export function drawPoseOverlay(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  landmarks: PoseLandmarkPoint[],
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (landmarks.length === 0) return;

  const lineWidth = Math.max(2, Math.round(Math.min(canvas.width, canvas.height) / 180));
  const dotRadius = Math.max(3, Math.round(lineWidth * 1.4));

  ctx.strokeStyle = "#d93864";
  ctx.lineWidth = lineWidth;
  ctx.lineCap = "round";

  for (const [aIdx, bIdx] of POSE_CONNECTIONS) {
    const a = landmarks[aIdx];
    const b = landmarks[bIdx];
    if (!a || !b) continue;
    if ((a.visibility ?? 0) < 0.25 || (b.visibility ?? 0) < 0.25) continue;
    ctx.beginPath();
    ctx.moveTo(a.x * canvas.width, a.y * canvas.height);
    ctx.lineTo(b.x * canvas.width, b.y * canvas.height);
    ctx.stroke();
  }

  for (const idx of Object.values(KEY_LANDMARK_INDICES)) {
    const p = landmarks[idx];
    if (!p || (p.visibility ?? 0) < 0.25) continue;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(p.x * canvas.width, p.y * canvas.height, dotRadius + 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#d93864";
    ctx.beginPath();
    ctx.arc(p.x * canvas.width, p.y * canvas.height, dotRadius, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Downscales an uploaded photo into a bounded JPEG data URL for transient API submission.
 * Never persists the photograph to disk or storage.
 */
export function compressImageToDataUrl(
  img: HTMLImageElement,
  maxDimension = 1024,
  quality = 0.88,
): string {
  const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable.");
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL("image/jpeg", quality);
}

/**
 * Rasterizes an SVG product image URL from /public/products/*.svg into a PNG data URL
 * so external virtual try-on models (e.g. IDM-VTON) receive a standard raster garment reference.
 */
export async function rasterizeProductImageToPng(
  imageUrl: string,
  size = 768,
): Promise<string> {
  const img = await loadImageElement(imageUrl);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable.");
  ctx.fillStyle = "#f5f4f2";
  ctx.fillRect(0, 0, size, size);
  const scale = Math.min(
    (size * 0.92) / Math.max(1, img.naturalWidth),
    (size * 0.92) / Math.max(1, img.naturalHeight),
  );
  const drawW = img.naturalWidth * scale;
  const drawH = img.naturalHeight * scale;
  ctx.drawImage(img, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);
  return canvas.toDataURL("image/png");
}
