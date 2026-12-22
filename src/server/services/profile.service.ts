import "server-only";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/api-response";
import type { UpdateProfileInput } from "@/schemas";
import type { MeDTO } from "@/types";
import type { AuthenticatedUser } from "@/lib/session";

export async function getMe(user: AuthenticatedUser): Promise<MeDTO> {
  const [fitProfile, cart] = await Promise.all([
    prisma.fitProfile.findUnique({ where: { userId: user.id } }),
    prisma.cart.findUnique({
      where: { userId: user.id },
      include: { items: { select: { quantity: true } } },
    }),
  ]);

  const cartCount = cart ? cart.items.reduce((sum, i) => sum + i.quantity, 0) : 0;

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    fitProfile: fitProfile
      ? {
          heightCm: fitProfile.heightCm,
          weightKg: fitProfile.weightKg,
          preferredFit: fitProfile.preferredFit,
          audience: fitProfile.audience,
          chestCm: fitProfile.chestCm,
          waistCm: fitProfile.waistCm,
          hipCm: fitProfile.hipCm,
          usualShoeSize: fitProfile.usualShoeSize,
          updatedAt: fitProfile.updatedAt.toISOString(),
        }
      : null,
    cartCount,
  };
}

export async function updateMyProfile(
  userId: string,
  input: UpdateProfileInput,
): Promise<MeDTO> {
  // Never accept role changes from client input!
  await prisma.$transaction(async (tx) => {
    if (input.name !== undefined) {
      await tx.user.update({
        where: { id: userId },
        data: { name: input.name },
      });
    }

    if (input.fitProfile) {
      const fp = input.fitProfile;
      await tx.fitProfile.upsert({
        where: { userId },
        create: {
          userId,
          heightCm: fp.heightCm ?? null,
          weightKg: fp.weightKg ?? null,
          preferredFit: fp.preferredFit,
          audience: fp.audience ?? "MEN",
          chestCm: fp.chestCm ?? null,
          waistCm: fp.waistCm ?? null,
          hipCm: fp.hipCm ?? null,
          usualShoeSize: fp.usualShoeSize ?? null,
        },
        update: {
          heightCm: fp.heightCm !== undefined ? fp.heightCm : undefined,
          weightKg: fp.weightKg !== undefined ? fp.weightKg : undefined,
          preferredFit: fp.preferredFit,
          audience: fp.audience !== undefined ? fp.audience : undefined,
          chestCm: fp.chestCm !== undefined ? fp.chestCm : undefined,
          waistCm: fp.waistCm !== undefined ? fp.waistCm : undefined,
          hipCm: fp.hipCm !== undefined ? fp.hipCm : undefined,
          usualShoeSize: fp.usualShoeSize !== undefined ? fp.usualShoeSize : undefined,
        },
      });
    }
  });

  const updatedUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, role: true },
  });
  if (!updatedUser) {
    throw new AppError("USER_NOT_FOUND", "Account not found.", 404);
  }
  return getMe(updatedUser);
}
