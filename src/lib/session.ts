import "server-only";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/api-response";
import {
  GUEST_COOKIE_NAME,
  deriveGuestEmail,
  deriveGuestUserId,
  extractCookieValue,
  isValidGuestToken,
} from "@/lib/guest-session";
import type { Role } from "@/types";

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  isGuestDemo?: boolean;
}

/**
 * Resolves an authenticated Better Auth session strictly from the database so
 * role changes or revocations take effect immediately.
 */
export async function getSessionUser(requestHeaders?: Headers): Promise<AuthenticatedUser | null> {
  try {
    const hdrs = requestHeaders ?? (await headers());
    const session = await auth.api.getSession({ headers: hdrs });
    if (!session?.user?.id) return null;

    const dbUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { id: true, name: true, email: true, role: true },
    });
    if (!dbUser) return null;

    return {
      id: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      role: dbUser.role,
      isGuestDemo: false,
    };
  } catch {
    return null;
  }
}

/**
 * Ensures an isolated database user record for the caller's unique HttpOnly
 * guest session token. Never shares a demo customer account across visitors
 * and never grants ADMIN privileges.
 */
async function ensureIsolatedGuestUser(requestHeaders?: Headers): Promise<AuthenticatedUser | null> {
  try {
    const hdrs = requestHeaders ?? (await headers());
    const rawToken = extractCookieValue(hdrs.get("cookie"), GUEST_COOKIE_NAME);
    if (!isValidGuestToken(rawToken)) return null;

    const guestId = deriveGuestUserId(rawToken);
    const guestEmail = deriveGuestEmail(guestId);

    const guest = await prisma.user.upsert({
      where: { id: guestId },
      create: {
        id: guestId,
        name: "Guest",
        email: guestEmail,
        emailVerified: false,
        role: "CUSTOMER",
      },
      update: {},
      select: { id: true, name: true, email: true, role: true },
    });

    // Guests can never hold ADMIN role.
    return {
      id: guest.id,
      name: guest.name,
      email: guest.email,
      role: "CUSTOMER",
      isGuestDemo: true,
    };
  } catch {
    return null;
  }
}

export async function getActiveUser(requestHeaders?: Headers): Promise<AuthenticatedUser | null> {
  const sessionUser = await getSessionUser(requestHeaders);
  if (sessionUser) return sessionUser;
  return ensureIsolatedGuestUser(requestHeaders);
}

export async function requireUser(requestHeaders?: Headers): Promise<AuthenticatedUser> {
  const user = await getActiveUser(requestHeaders);
  if (!user) {
    throw new AppError("UNAUTHORIZED", "Please sign in or reload to start a session.", 401);
  }
  return user;
}

/**
 * Strictly requires an authenticated (non-guest) DB-backed ADMIN session.
 */
export async function requireAdmin(requestHeaders?: Headers): Promise<AuthenticatedUser> {
  const user = await getSessionUser(requestHeaders);
  if (!user) {
    throw new AppError("UNAUTHORIZED", "Please sign in with an administrator account.", 401);
  }
  if (user.role !== "ADMIN") {
    throw new AppError("FORBIDDEN", "Administrator access is required for Store Insights.", 403);
  }
  return user;
}
