import crypto from "node:crypto";

export const GUEST_COOKIE_NAME = "ft_guest_sid";

const GUEST_TOKEN_RE = /^[A-Za-z0-9_-]{16,128}$/;

export function isValidGuestToken(token: string | null | undefined): token is string {
  return typeof token === "string" && GUEST_TOKEN_RE.test(token);
}

/**
 * Derives a deterministic, non-reversible database user ID from a high-entropy
 * guest session cookie token so each guest has an isolated profile, cart, and
 * saved looks without sharing any demo account.
 */
export function deriveGuestUserId(token: string): string {
  const hash = crypto.createHash("sha256").update(token).digest("hex").slice(0, 24);
  return `guest_${hash}`;
}

export function deriveGuestEmail(guestUserId: string): string {
  return `${guestUserId}@guest.fittogether.local`;
}

export function extractCookieValue(
  cookieHeader: string | null | undefined,
  cookieName: string,
): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === cookieName) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}
