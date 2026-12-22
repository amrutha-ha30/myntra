import { AppError, assertSameOrigin, handleRouteError, jsonOk } from "@/lib/api-response";
import { checkRateLimit, getClientKey } from "@/lib/rate-limit";
import { getActiveUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { OutfitSuggestRequestSchema } from "@/schemas";
import { runOutfitSuggestion } from "@/server/services/outfit.service";
import type { OutfitSlot } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const rl = checkRateLimit(getClientKey(request, "suggest"), {
      limit: 60,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      throw new AppError(
        "RATE_LIMITED",
        `Too many remix requests. Please try again in ${rl.retryAfterSeconds}s.`,
        429,
      );
    }

    const body = await request.json();
    const parsed = OutfitSuggestRequestSchema.parse(body);

    // Enrich with the caller's saved FitProfile shoe size when not explicitly supplied.
    let preferredSizeBySlot: Partial<Record<OutfitSlot, string>> | undefined =
      parsed.preferredSizeBySlot;
    const user = await getActiveUser(request.headers);
    if (user && parsed.thirdSlotType === "FOOTWEAR" && !preferredSizeBySlot?.THIRD) {
      const fp = await prisma.fitProfile.findUnique({
        where: { userId: user.id },
        select: { usualShoeSize: true },
      });
      if (fp?.usualShoeSize != null) {
        preferredSizeBySlot = {
          ...preferredSizeBySlot,
          THIRD: String(Math.round(fp.usualShoeSize)),
        };
      }
    }

    const result = await runOutfitSuggestion({
      ...parsed,
      preferredSizeBySlot,
    });
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
