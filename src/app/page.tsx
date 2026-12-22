import Link from "next/link";
import { ArrowRight, Layers, Ruler, ShieldCheck, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ProductCard } from "@/components/catalog/product-card";
import { ProductImage } from "@/components/product-image";
import { getFeaturedProducts } from "@/server/services/catalog.service";
import { prisma } from "@/lib/prisma";
import { formatINR } from "@/lib/currency";
import { OCCASION_LABELS } from "@/lib/constants";

export const dynamic = "force-dynamic";

const OCCASION_CARDS = [
  {
    key: "OFFICE",
    title: "Office Under ₹2,500",
    subtitle: "Crisp shirts, neutral trousers & finishing pieces",
    href: "/builder?occasion=OFFICE&budget=2500",
  },
  {
    key: "CASUAL",
    title: "Everyday Casual",
    subtitle: "Breathable linen, chinos & clean sneakers",
    href: "/catalog?occasion=CASUAL",
  },
  {
    key: "ETHNIC",
    title: "Festive & Ethnic",
    subtitle: "Embroidered kurtas paired with juttis & stoles",
    href: "/builder?occasion=ETHNIC&budget=4000",
  },
  {
    key: "PARTY",
    title: "Evening & Party",
    subtitle: "Sharp silhouettes & elevated tones",
    href: "/catalog?occasion=PARTY",
  },
] as const;

export default async function HomePage() {
  let featuredProducts: Awaited<ReturnType<typeof getFeaturedProducts>> = [];
  let featuredLooks: Array<{
    id: string;
    title: string;
    occasion: "OFFICE" | "CASUAL" | "ETHNIC" | "PARTY";
    shareToken: string | null;
    totalPricePaise: number;
    thumbs: string[];
  }> = [];

  try {
    featuredProducts = await getFeaturedProducts(8);
    const outfits = await prisma.outfit.findMany({
      where: { sharingEnabled: true, deletedAt: null, isSeedData: true },
      include: {
        items: {
          include: { product: { select: { pricePaise: true, images: true } } },
        },
      },
      take: 3,
      orderBy: { createdAt: "asc" },
    });
    featuredLooks = outfits.map((o) => ({
      id: o.id,
      title: o.title,
      occasion: o.occasion,
      shareToken: o.shareToken,
      totalPricePaise: o.items.reduce((s, i) => s + i.product.pricePaise, 0),
      thumbs: o.items.map((i) => i.product.images[0] ?? "/products/placeholder.svg"),
    }));
  } catch {
    // Allow graceful fallback if DB is temporarily unreachable
  }

  return (
    <div className="space-y-12">
      {/* Shop by Section: Men, Women & Kids */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-[var(--ft-ink)]">
              Shop by Section
            </h2>
            <p className="text-sm text-[var(--ft-ink-muted)]">
              Demo catalog with audience-aware FitVision, Virtual Try-On, Outfit Builder &amp; sizing charts.
            </p>
          </div>
          <Link href="/catalog" className="text-sm font-semibold text-[var(--ft-brand)] hover:underline whitespace-nowrap">
            All products →
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { label: "Men", desc: "Workwear shirts, tailored trousers, kurtas & footwear", href: "/catalog?audience=MEN" },
            { label: "Women", desc: "Satin blouses, Chanderi kurtis, palazzos, loafers & totes", href: "/catalog?audience=WOMEN" },
            { label: "Kids", desc: "Age-sized cotton tees, chinos, festive wear & easy-strap shoes", href: "/catalog?audience=KIDS" },
          ].map((sec) => (
            <Link
              key={sec.label}
              href={sec.href}
              className="ft-card p-5 transition-colors hover:border-[var(--ft-brand)] group"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-[var(--ft-ink)] group-hover:text-[var(--ft-brand)]">
                  {sec.label}
                </h3>
                <ArrowRight className="h-4 w-4 text-[var(--ft-brand)]" />
              </div>
              <p className="mt-1 text-xs text-[var(--ft-ink-muted)]">{sec.desc}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Compact storefront hero */}
      <section className="rounded-2xl border border-[var(--ft-border)] bg-white p-6 sm:p-10 grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:items-center">
        <div>
          <Badge tone="brand">Prototype · Rule-based Outfit Builder</Badge>
          <h1 className="mt-3 text-3xl sm:text-4xl font-bold tracking-tight text-[var(--ft-ink)] leading-tight">
            Build complete outfits within budget — and choose your size with clarity.
          </h1>
          <p className="mt-3 max-w-xl text-sm sm:text-base text-[var(--ft-ink-muted)] leading-relaxed">
            Lock a piece you love, remix matching items with deterministic compatibility rules, inspect product-specific fit estimates, and share your look before mock checkout.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button size="lg" asChild>
              <Link href="/builder?occasion=OFFICE&budget=2500">
                Build an Office Look <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/fitvision">Try FitVision AI</Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/catalog">Browse All Products</Link>
            </Button>
          </div>
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-[var(--ft-ink-muted)]">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-[var(--ft-brand)] shrink-0" />
              <span>Lock &amp; Remix within budget</span>
            </div>
            <div className="flex items-center gap-2">
              <Ruler className="h-4 w-4 text-[var(--ft-brand)] shrink-0" />
              <span>Explained size estimates</span>
            </div>
            <div className="flex items-center gap-2">
              <Share2 className="h-4 w-4 text-[var(--ft-brand)] shrink-0" />
              <span>Public shareable looks</span>
            </div>
          </div>
        </div>

        {/* Interactive demo callout */}
        <div className="rounded-xl border border-[var(--ft-border)] bg-[var(--ft-bg)] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--ft-brand)]">
              Featured Demo Scenario
            </p>
            <Badge tone="success">Under ₹2,500</Badge>
          </div>
          <p className="text-sm font-semibold text-[var(--ft-ink)]">
            &ldquo;I need an office outfit under ₹2,500. Keep this shirt and find matching pieces within my budget.&rdquo;
          </p>
          <p className="text-xs text-[var(--ft-ink-muted)] leading-relaxed">
            Starts with Kora Thread&rsquo;s Crisp White Poplin Shirt locked in the Top slot, then lets you remix trousers and accessories, check fit estimates, save, share, and complete a mock order.
          </p>
          <div className="pt-1 flex items-center gap-2 text-xs text-[var(--ft-ink-subtle)]">
            <ShieldCheck className="h-4 w-4 text-[var(--ft-success)]" />
            <span>No real payments · Server-validated pricing &amp; stock</span>
          </div>
          <Button variant="secondary" size="sm" className="w-full" asChild>
            <Link href="/builder?occasion=OFFICE&budget=2500&lock=kora-crisp-white-poplin-shirt">
              Launch Office Demo in Builder
            </Link>
          </Button>
        </div>
      </section>

      {/* Occasion shortcuts */}
      <section aria-labelledby="occasions-heading" className="space-y-4">
        <div className="flex items-end justify-between">
          <h2 id="occasions-heading" className="text-xl font-bold text-[var(--ft-ink)]">
            Shop by occasion
          </h2>
          <Link href="/catalog" className="text-sm font-medium text-[var(--ft-brand)] hover:underline">
            View catalog
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {OCCASION_CARDS.map((card) => (
            <Link
              key={card.key}
              href={card.href}
              className="ft-card p-5 transition-colors hover:border-[var(--ft-brand)] flex flex-col justify-between gap-3"
            >
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-[var(--ft-brand)]">
                  {OCCASION_LABELS[card.key]}
                </p>
                <h3 className="mt-1 text-base font-bold text-[var(--ft-ink)]">{card.title}</h3>
                <p className="mt-1 text-xs text-[var(--ft-ink-muted)]">{card.subtitle}</p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--ft-ink)]">
                Explore <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured shared looks */}
      {featuredLooks.length > 0 ? (
        <section aria-labelledby="looks-heading" className="space-y-4">
          <div className="flex items-end justify-between">
            <h2 id="looks-heading" className="text-xl font-bold text-[var(--ft-ink)]">
              Featured shared looks
            </h2>
            <Link href="/builder" className="text-sm font-medium text-[var(--ft-brand)] hover:underline">
              Create your own
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {featuredLooks.map((look) => (
              <Link
                key={look.id}
                href={look.shareToken ? `/looks/${look.shareToken}` : "/builder"}
                className="ft-card overflow-hidden hover:shadow-md transition-shadow"
              >
                <div className="grid grid-cols-3 gap-px bg-[var(--ft-border)]">
                  {look.thumbs.slice(0, 3).map((src, idx) => (
                    <ProductImage
                      key={idx}
                      src={src}
                      alt={`${look.title} item ${idx + 1}`}
                      className="aspect-[4/5]"
                    />
                  ))}
                </div>
                <div className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <Badge tone="neutral">{OCCASION_LABELS[look.occasion]}</Badge>
                    <h3 className="mt-1 text-sm font-semibold text-[var(--ft-ink)] truncate">
                      {look.title}
                    </h3>
                  </div>
                  <p className="text-sm font-bold text-[var(--ft-ink)] shrink-0">
                    {formatINR(look.totalPricePaise)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* Featured products */}
      <section aria-labelledby="featured-heading" className="space-y-4">
        <div className="flex items-end justify-between">
          <h2 id="featured-heading" className="text-xl font-bold text-[var(--ft-ink)]">
            Curated pieces
          </h2>
          <Link href="/catalog" className="text-sm font-medium text-[var(--ft-brand)] hover:underline">
            See all 48 products
          </Link>
        </div>
        {featuredProducts.length > 0 ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {featuredProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        ) : (
          <div className="ft-card p-6 text-sm text-[var(--ft-ink-muted)]">
            Catalog database is not connected yet. Configure `DATABASE_URL`, run migrations, and run `npm run db:seed` to populate all 48 curated products.
          </div>
        )}
      </section>
    </div>
  );
}
