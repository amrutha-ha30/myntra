import { describe, expect, it } from "vitest";
import {
  GUEST_COOKIE_NAME,
  deriveGuestEmail,
  deriveGuestUserId,
  extractCookieValue,
  isValidGuestToken,
} from "@/lib/guest-session";

describe("guest session isolation", () => {
  it("derives distinct isolated user IDs and emails for different guests", () => {
    const tokenA = "guestTokenAlpha1234567890";
    const tokenB = "guestTokenBravo1234567890";

    const idA = deriveGuestUserId(tokenA);
    const idB = deriveGuestUserId(tokenB);

    expect(idA).not.toBe(idB);
    expect(idA).toMatch(/^guest_[a-f0-9]{24}$/);
    expect(deriveGuestEmail(idA)).not.toBe(deriveGuestEmail(idB));
    expect(deriveGuestEmail(idA)).toContain("@guest.fittogether.local");
  });

  it("derives the same deterministic ID for the same guest token", () => {
    const token = "guestTokenRepeat1234567890";
    expect(deriveGuestUserId(token)).toBe(deriveGuestUserId(token));
  });

  it("rejects short, empty, or malformed guest tokens", () => {
    expect(isValidGuestToken("")).toBe(false);
    expect(isValidGuestToken("short")).toBe(false);
    expect(isValidGuestToken("bad token with spaces!")).toBe(false);
    expect(isValidGuestToken(null)).toBe(false);
    expect(isValidGuestToken("valid_guest_token_12345")).toBe(true);
  });

  it("extracts the guest cookie safely from Cookie headers", () => {
    const header = `other=abc; ${GUEST_COOKIE_NAME}=guestTokenAlpha1234567890; theme=light`;
    expect(extractCookieValue(header, GUEST_COOKIE_NAME)).toBe("guestTokenAlpha1234567890");
    expect(extractCookieValue("other=abc", GUEST_COOKIE_NAME)).toBeNull();
    expect(extractCookieValue(null, GUEST_COOKIE_NAME)).toBeNull();
  });
});
