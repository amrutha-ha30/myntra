"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ShoppingBag,
  User,
  Menu,
  X,
  BarChart3,
  Layers,
  Compass,
  Bookmark,
  Package,
  Scan,
  Users,
} from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import type { MeDTO } from "@/types";
import { cn } from "@/lib/utils";

interface SiteHeaderProps {
  initialUser: {
    id: string;
    name: string;
    email: string;
    role: "CUSTOMER" | "ADMIN";
    isGuestDemo?: boolean;
  } | null;
}

export function SiteHeader({ initialUser }: SiteHeaderProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = React.useState(false);

  const meQuery = useQuery({
    queryKey: ["me"],
    queryFn: () => apiRequest<MeDTO>("/api/me"),
    retry: false,
    staleTime: 10_000,
  });

  const user = meQuery.data ?? initialUser;
  const cartCount = meQuery.data?.cartCount ?? 0;

  const links = [
    { href: "/catalog?audience=MEN", label: "Men", icon: Compass },
    { href: "/catalog?audience=WOMEN", label: "Women", icon: Compass },
    { href: "/catalog?audience=KIDS", label: "Kids", icon: Compass },
    { href: "/catalog", label: "Discover", icon: Compass },
    { href: "/builder", label: "Build a Look", icon: Layers },
    { href: "/squad", label: "Squad Room", icon: Users },
    { href: "/fitvision", label: "FitVision AI", icon: Scan },
    { href: "/lookbook", label: "My Looks", icon: Bookmark },
    { href: "/orders", label: "Orders", icon: Package },
    ...(user?.role === "ADMIN"
      ? [{ href: "/insights", label: "Store Insights", icon: BarChart3 }]
      : []),
  ];

  const isActive = (href: string) =>
    href === "/"
      ? pathname === "/"
      : href.includes("?")
        ? false
        : pathname === href || pathname.startsWith(`${href}/`);

  React.useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--ft-border)] bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-6 min-w-0">
          <Link href="/" className="flex items-center gap-2 shrink-0">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--ft-brand)] text-white text-sm font-bold tracking-tight">
              FT
            </span>
            <span className="flex flex-col leading-none">
              <span className="text-[15px] font-bold tracking-tight text-[var(--ft-ink)]">
                FitTogether
              </span>
              <span className="text-[10px] font-medium uppercase tracking-widest text-[var(--ft-ink-subtle)]">
                Smart Outfits · Fit
              </span>
            </span>
          </Link>

          <nav aria-label="Main navigation" className="hidden lg:flex items-center gap-1">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={isActive(link.href) ? "page" : undefined}
                className={cn(
                  "rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap",
                  isActive(link.href)
                    ? "bg-[var(--ft-brand-soft)] text-[var(--ft-brand)]"
                    : "text-[var(--ft-ink-muted)] hover:bg-[var(--ft-surface-muted)] hover:text-[var(--ft-ink)]",
                )}
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/cart"
            aria-label={`Cart${cartCount > 0 ? ` (${cartCount} items)` : ""}`}
            aria-current={isActive("/cart") ? "page" : undefined}
            className={cn(
              "relative inline-flex h-10 items-center gap-1.5 rounded-lg border px-2.5 text-sm font-medium transition-colors",
              isActive("/cart")
                ? "border-[var(--ft-brand)] bg-[var(--ft-brand-soft)] text-[var(--ft-brand)]"
                : "border-[var(--ft-border)] bg-white text-[var(--ft-ink)] hover:bg-[var(--ft-surface-muted)]",
            )}
          >
            <ShoppingBag className="h-4 w-4" />
            <span className="hidden sm:inline">Cart</span>
            {cartCount > 0 ? (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--ft-brand)] px-1.5 text-[11px] font-semibold text-white">
                {cartCount}
              </span>
            ) : null}
          </Link>

          {user ? (
            <Link
              href="/profile"
              aria-current={isActive("/profile") ? "page" : undefined}
              className={cn(
                "inline-flex h-10 items-center gap-1.5 rounded-lg border px-2.5 text-sm font-medium transition-colors",
                isActive("/profile")
                  ? "border-[var(--ft-brand)] bg-[var(--ft-brand-soft)] text-[var(--ft-brand)]"
                  : "border-[var(--ft-border)] bg-white text-[var(--ft-ink)] hover:bg-[var(--ft-surface-muted)]",
              )}
            >
              <User className="h-4 w-4" />
              <span className="hidden sm:inline max-w-[110px] truncate">{user.name}</span>
            </Link>
          ) : (
            <Link
              href="/sign-in"
              className="inline-flex h-10 items-center rounded-lg bg-[var(--ft-ink)] px-3.5 text-sm font-medium text-white hover:bg-[#32302d] transition-colors whitespace-nowrap"
            >
              Sign in
            </Link>
          )}

          <button
            type="button"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            onClick={() => setMenuOpen((o) => !o)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--ft-border)] text-[var(--ft-ink)] lg:hidden cursor-pointer"
          >
            {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {menuOpen ? (
        <nav
          id="mobile-nav"
          aria-label="Mobile navigation"
          className="border-t border-[var(--ft-border)] bg-white px-4 py-3 lg:hidden"
        >
          <div className="flex flex-col gap-1">
            {links.map((link) => {
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={isActive(link.href) ? "page" : undefined}
                  onClick={() => setMenuOpen(false)}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg px-3 py-3 text-sm font-medium",
                    isActive(link.href)
                      ? "bg-[var(--ft-brand-soft)] text-[var(--ft-brand)]"
                      : "text-[var(--ft-ink-muted)] hover:bg-[var(--ft-surface-muted)]",
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {link.label}
                </Link>
              );
            })}
            <Link
              href={user ? "/profile" : "/sign-in"}
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-2.5 rounded-lg px-3 py-3 text-sm font-medium text-[var(--ft-ink-muted)] hover:bg-[var(--ft-surface-muted)]"
            >
              <User className="h-4 w-4" />
              {user ? `Profile (${user.name})` : "Sign in / Create account"}
            </Link>
          </div>
        </nav>
      ) : null}
    </header>
  );
}
