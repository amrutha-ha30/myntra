import { NextRequest, NextResponse } from "next/server";

const GUEST_COOKIE_NAME = "ft_guest_sid";

/**
 * Next.js 16 Proxy: issues an isolated, high-entropy HttpOnly guest session
 * cookie to visitors who do not yet have one so guests never share a single
 * demo customer account, cart, profile, or saved looks.
 */
export function proxy(request: NextRequest) {
  const existing = request.cookies.get(GUEST_COOKIE_NAME)?.value;
  if (existing && existing.length >= 16) {
    return NextResponse.next();
  }

  const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  const requestHeaders = new Headers(request.headers);
  const prevCookie = request.headers.get("cookie");
  requestHeaders.set(
    "cookie",
    prevCookie ? `${prevCookie}; ${GUEST_COOKIE_NAME}=${token}` : `${GUEST_COOKIE_NAME}=${token}`,
  );

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });

  response.cookies.set({
    name: GUEST_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30, // 30 days
  });

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|demo/|products/|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)",
  ],
};
