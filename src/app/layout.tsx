import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { getActiveUser } from "@/lib/session";

export const metadata: Metadata = {
  title: {
    default: "FitTogether — Smart Outfit Builder & Size-Confidence Storefront",
    template: "%s | FitTogether",
  },
  description:
    "Combine tops, bottoms, footwear, and accessories within your budget, check product-specific fit estimates, save, share, and place mock orders.",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sessionUser = await getActiveUser();

  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col font-sans antialiased">
        <Providers>
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-[var(--ft-ink)] focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
          >
            Skip to main content
          </a>
          <SiteHeader initialUser={sessionUser} />
          <main id="main-content" tabIndex={-1} className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 focus:outline-none">
            {children}
          </main>
          <SiteFooter />
        </Providers>
      </body>
    </html>
  );
}
