import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { FitVisionOutfitTryOnSchema } from "@/schemas/fitvision";
import {
  generateOutfitVirtualTryOn,
  getTryOnConfigStatus,
} from "@/server/services/fitvision-tryon.service";

// Minimal valid 1x1 PNG data URI (no real AI calls or network traffic).
const SAMPLE_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

describe("FitVisionOutfitTryOnSchema", () => {
  it("accepts a complete TOP + BOTTOM + FOOTWEAR outfit payload", () => {
    const parsed = FitVisionOutfitTryOnSchema.safeParse({
      useDemoModel: true,
      top: { productId: "top-1", garmentImageDataUrl: SAMPLE_PNG_DATA_URL },
      bottom: { productId: "bot-1", garmentImageDataUrl: SAMPLE_PNG_DATA_URL },
      footwear: { productId: "shoe-1", garmentImageDataUrl: SAMPLE_PNG_DATA_URL },
    });
    expect(parsed.success).toBe(true);
  });

  it("accepts partial selections (e.g. BOTTOM only)", () => {
    const parsed = FitVisionOutfitTryOnSchema.safeParse({
      useDemoModel: true,
      bottom: { productId: "bot-1", garmentImageDataUrl: SAMPLE_PNG_DATA_URL },
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects empty outfit payloads with no items", () => {
    const parsed = FitVisionOutfitTryOnSchema.safeParse({
      useDemoModel: true,
    });
    expect(parsed.success).toBe(false);
  });
});

describe("getTryOnConfigStatus", () => {
  it("reports both IDM-VTON (TOP-only) and FastFit-MR-1024 (full outfit) capabilities", () => {
    const status = getTryOnConfigStatus();
    expect(status.configured).toBe(true);
    expect(status.spaceId).toBe("yisol/IDM-VTON");
    expect(status.outfitSpaceId).toBe("amna-mumtaz/fastfit");
    expect(status.supportedCategories).toEqual(["TOP", "BOTTOM", "FOOTWEAR"]);
  });
});

describe("generateOutfitVirtualTryOn (mocked, zero GPU quota)", () => {
  it("sends TOP, BOTTOM, and FOOTWEAR blobs to FastFit /generate and returns a data URI", async () => {
    const predict = vi.fn().mockResolvedValue({
      data: [
        { url: "https://example.invalid/mock-result.png" },
        "Done in 14.2s — success_generation",
      ],
    });
    const connectClient = vi.fn().mockResolvedValue({ predict });
    const fakeBytes = Uint8Array.from([137, 80, 78, 71]);
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(fakeBytes, {
        status: 200,
        headers: { "content-type": "image/png" },
      }),
    );
    const loadDemoPerson = vi
      .fn()
      .mockResolvedValue(new Blob([fakeBytes], { type: "image/png" }));

    const result = await generateOutfitVirtualTryOn(
      {
        useDemoModel: true,
        topImageDataUrl: SAMPLE_PNG_DATA_URL,
        bottomImageDataUrl: SAMPLE_PNG_DATA_URL,
        footwearImageDataUrl: SAMPLE_PNG_DATA_URL,
      },
      {
        connectClient: connectClient as unknown as Parameters<
          typeof generateOutfitVirtualTryOn
        >[1] extends infer D
          ? D extends { connectClient?: infer C }
            ? C
            : never
          : never,
        fetchImpl: fetchImpl as unknown as typeof fetch,
        loadDemoPerson,
      },
    );

    expect(connectClient).toHaveBeenCalledWith("amna-mumtaz/fastfit", expect.any(Object));
    expect(predict).toHaveBeenCalledTimes(1);
    const [endpoint, payload] = predict.mock.calls[0] as [string, Record<string, unknown>];
    expect(endpoint).toBe("/generate");
    expect(payload.person_img).toBeInstanceOf(Blob);
    expect(payload.upper_img).toBeInstanceOf(Blob);
    expect(payload.lower_img).toBeInstanceOf(Blob);
    expect(payload.shoe_img).toBeInstanceOf(Blob);
    expect(payload.dress_img).toBeNull();
    expect(payload.bag_img).toBeNull();
    expect(payload.ref_height).toBe(512);
    expect(payload.num_inference_steps).toBe(25);
    expect(payload.guidance_scale).toBe(2.5);
    expect(payload.use_square_mask).toBe(false);
    expect(payload.enable_pose).toBe(true);

    expect(result.imageUrl.startsWith("data:image/png;base64,")).toBe(true);
    expect(result.categoriesUsed).toEqual(["TOP", "BOTTOM", "FOOTWEAR"]);
    expect(result.usedDemoModel).toBe(true);
    expect(result.spaceId).toBe("amna-mumtaz/fastfit");
  });

  it("passes null for unselected slots in partial outfit generation", async () => {
    const predict = vi.fn().mockResolvedValue({
      data: [
        { url: "https://example.invalid/mock-result.png" },
        "Done in 10.0s — success_generation",
      ],
    });
    const connectClient = vi.fn().mockResolvedValue({ predict });
    const fakeBytes = Uint8Array.from([1, 2, 3, 4]);
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(fakeBytes, {
        status: 200,
        headers: { "content-type": "image/png" },
      }),
    );
    const loadDemoPerson = vi
      .fn()
      .mockResolvedValue(new Blob([fakeBytes], { type: "image/png" }));

    const result = await generateOutfitVirtualTryOn(
      {
        useDemoModel: true,
        bottomImageDataUrl: SAMPLE_PNG_DATA_URL,
      },
      {
        connectClient: connectClient as unknown as NonNullable<
          Parameters<typeof generateOutfitVirtualTryOn>[1]
        >["connectClient"],
        fetchImpl: fetchImpl as unknown as typeof fetch,
        loadDemoPerson,
      },
    );

    const [, payload] = predict.mock.calls[0] as [string, Record<string, unknown>];
    expect(payload.upper_img).toBeNull();
    expect(payload.lower_img).toBeInstanceOf(Blob);
    expect(payload.shoe_img).toBeNull();
    expect(result.categoriesUsed).toEqual(["BOTTOM"]);
  });

  it("rejects empty garment selections without contacting Hugging Face", async () => {
    const connectClient = vi.fn();
    await expect(
      generateOutfitVirtualTryOn(
        { useDemoModel: true },
        {
          connectClient: connectClient as unknown as NonNullable<
            Parameters<typeof generateOutfitVirtualTryOn>[1]
          >["connectClient"],
        },
      ),
    ).rejects.toMatchObject({ code: "NO_GARMENT_SELECTED" });
    expect(connectClient).not.toHaveBeenCalled();
  });

  it("maps ZeroGPU quota exhaustion errors to TRYON_QUOTA_EXHAUSTED (429)", async () => {
    const predict = vi
      .fn()
      .mockRejectedValue(new Error("You have exceeded your ZeroGPU free GPU quota."));
    const connectClient = vi.fn().mockResolvedValue({ predict });
    const loadDemoPerson = vi
      .fn()
      .mockResolvedValue(new Blob([Uint8Array.from([1])], { type: "image/png" }));

    await expect(
      generateOutfitVirtualTryOn(
        {
          useDemoModel: true,
          topImageDataUrl: SAMPLE_PNG_DATA_URL,
        },
        {
          connectClient: connectClient as unknown as NonNullable<
            Parameters<typeof generateOutfitVirtualTryOn>[1]
          >["connectClient"],
          loadDemoPerson,
        },
      ),
    ).rejects.toMatchObject({ code: "TRYON_QUOTA_EXHAUSTED", status: 429 });
  });

  it("throws TRYON_EMPTY_OUTPUT when the Space returns null image with an error status", async () => {
    const predict = vi.fn().mockResolvedValue({
      data: [null, "Done in 0.2s — error_generation_failed"],
    });
    const connectClient = vi.fn().mockResolvedValue({ predict });
    const loadDemoPerson = vi
      .fn()
      .mockResolvedValue(new Blob([Uint8Array.from([1])], { type: "image/png" }));

    await expect(
      generateOutfitVirtualTryOn(
        {
          useDemoModel: true,
          footwearImageDataUrl: SAMPLE_PNG_DATA_URL,
        },
        {
          connectClient: connectClient as unknown as NonNullable<
            Parameters<typeof generateOutfitVirtualTryOn>[1]
          >["connectClient"],
          loadDemoPerson,
        },
      ),
    ).rejects.toMatchObject({ code: "TRYON_EMPTY_OUTPUT" });
  });

  it("preserves `this` binding when calling Client.connect directly (regression test)", async () => {
    const { Client } = await import("@gradio/client");
    const fakeBytes = Uint8Array.from([137, 80, 78, 71]);
    const predict = vi.fn().mockResolvedValue({
      data: [
        { url: "https://example.invalid/mock-result.png" },
        "Done in 12.0s — success_generation",
      ],
    });
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(fakeBytes, {
        status: 200,
        headers: { "content-type": "image/png" },
      }),
    );
    const loadDemoPerson = vi
      .fn()
      .mockResolvedValue(new Blob([fakeBytes], { type: "image/png" }));

    const connectSpy = vi.spyOn(Client, "connect").mockImplementation(async function (
      this: typeof Client,
    ) {
      // Mirrors @gradio/client's `static async connect` which executes `new this(...)`.
      if (typeof this !== "function") {
        throw new TypeError("this is not a constructor");
      }
      expect(this).toBe(Client);
      return { predict } as unknown as Awaited<ReturnType<typeof Client.connect>>;
    });

    try {
      const result = await generateOutfitVirtualTryOn(
        {
          useDemoModel: true,
          topImageDataUrl: SAMPLE_PNG_DATA_URL,
        },
        {
          fetchImpl: fetchImpl as unknown as typeof fetch,
          loadDemoPerson,
        },
      );
      expect(connectSpy).toHaveBeenCalledTimes(1);
      expect(result.imageUrl.startsWith("data:image/png;base64,")).toBe(true);
    } finally {
      connectSpy.mockRestore();
    }
  });
});
