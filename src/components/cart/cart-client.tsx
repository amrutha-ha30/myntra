"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { formatINR } from "@/lib/currency";
import { AUDIENCE_LABELS, MAX_CART_LINE_QUANTITY } from "@/lib/constants";
import type { CartDTO } from "@/types";
import { ProductImage } from "@/components/product-image";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState, ErrorBanner } from "@/components/empty-state";
import { useToast } from "@/components/providers";

interface CartClientProps {
  initialCart: CartDTO;
}

export function CartClient({ initialCart }: CartClientProps) {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const cartQuery = useQuery({
    queryKey: ["cart"],
    queryFn: () => apiRequest<CartDTO>("/api/cart"),
    initialData: initialCart,
  });

  const cart = cartQuery.data;

  const updateQty = async (itemId: string, nextQty: number) => {
    setBusyId(itemId);
    try {
      const updated = await apiRequest<CartDTO>(`/api/cart/items/${itemId}`, {
        method: "PATCH",
        body: JSON.stringify({ quantity: nextQty }),
      });
      queryClient.setQueryData(["cart"], updated);
      await queryClient.invalidateQueries({ queryKey: ["me"] });
    } catch (err) {
      notify({
        title: "Could not update quantity",
        description: err instanceof Error ? err.message : "Please try again.",
        tone: "error",
      });
      await cartQuery.refetch();
    } finally {
      setBusyId(null);
    }
  };

  const removeItem = async (itemId: string) => {
    setBusyId(itemId);
    try {
      const updated = await apiRequest<CartDTO>(`/api/cart/items/${itemId}`, {
        method: "DELETE",
      });
      queryClient.setQueryData(["cart"], updated);
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      notify({ title: "Removed from cart", tone: "info" });
    } catch (err) {
      notify({
        title: "Could not remove item",
        description: err instanceof Error ? err.message : "Please try again.",
        tone: "error",
      });
    } finally {
      setBusyId(null);
    }
  };

  if (cart.items.length === 0) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ft-ink)]">
          Shopping Cart
        </h1>
        <EmptyState
          icon={<ShoppingBag className="h-5 w-5" />}
          title="Your cart is empty"
          description="Browse individual pieces or add a complete 3-piece outfit from the builder."
          action={
            <>
              <Button asChild>
                <Link href="/builder">Build a Look</Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href="/catalog">Browse Catalog</Link>
              </Button>
            </>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ft-ink)]">
          Shopping Cart
        </h1>
        <p className="mt-1 text-sm text-[var(--ft-ink-muted)]">
          {cart.itemCount} item{cart.itemCount === 1 ? "" : "s"} · Stock is verified again when you place your mock order.
        </p>
      </div>

      {cartQuery.isError ? (
        <ErrorBanner
          message={cartQuery.error instanceof Error ? cartQuery.error.message : "Failed to refresh cart."}
          onRetry={() => cartQuery.refetch()}
        />
      ) : null}

      {cart.hasIssues ? (
        <div
          role="alert"
          className="rounded-xl border border-[#fed7aa] bg-[var(--ft-warning-soft)] p-3.5 text-xs text-[var(--ft-warning)] flex items-center gap-2"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          Some items in your cart need attention before you can proceed to mock checkout.
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1.4fr_0.8fr] lg:items-start">
        <div className="space-y-3">
          {cart.items.map((item) => (
            <article key={item.id} className="ft-card p-4 flex gap-4">
              <Link href={`/products/${item.productSlug}`} className="shrink-0">
                <ProductImage
                  src={item.image}
                  alt={item.imageAlt}
                  className="h-28 w-22 rounded-lg"
                />
              </Link>

              <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ft-ink-subtle)]">
                      {item.brand}
                    </p>
                    <Link
                      href={`/products/${item.productSlug}`}
                      className="text-sm font-bold text-[var(--ft-ink)] hover:text-[var(--ft-brand)] line-clamp-2"
                    >
                      {item.productName}
                    </Link>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      <Badge tone="brand">{AUDIENCE_LABELS[item.audience]}</Badge>
                      <Badge tone="neutral">
                        Size: {item.sizeLabel === "ONE_SIZE" ? "One Size" : item.category === "FOOTWEAR" ? `UK ${item.sizeLabel}` : item.sizeLabel}
                      </Badge>
                      <span className="text-xs text-[var(--ft-ink-muted)]">
                        {formatINR(item.unitPricePaise)} each
                      </span>
                    </div>
                  </div>
                  <p className="text-sm font-bold text-[var(--ft-ink)] shrink-0">
                    {formatINR(item.lineTotalPaise)}
                  </p>
                </div>

                {item.warning ? (
                  <p className="text-xs font-medium text-[var(--ft-danger)]">{item.warning}</p>
                ) : null}

                <div className="flex items-center justify-between pt-1">
                  <div className="inline-flex items-center rounded-lg border border-[var(--ft-border-strong)] bg-white">
                    <button
                      type="button"
                      aria-label={`Decrease quantity for ${item.productName}`}
                      disabled={busyId === item.id || item.quantity <= 1}
                      onClick={() => updateQty(item.id, item.quantity - 1)}
                      className="inline-flex h-9 w-9 items-center justify-center text-[var(--ft-ink)] disabled:opacity-40 cursor-pointer"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[30px] text-center text-xs font-bold" aria-live="polite">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      aria-label={`Increase quantity for ${item.productName}`}
                      disabled={
                        busyId === item.id ||
                        item.quantity >= MAX_CART_LINE_QUANTITY ||
                        item.quantity >= item.stockQuantity
                      }
                      onClick={() => updateQty(item.id, item.quantity + 1)}
                      className="inline-flex h-9 w-9 items-center justify-center text-[var(--ft-ink)] disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    aria-label={`Remove ${item.productName} from cart`}
                    disabled={busyId === item.id}
                    onClick={() => removeItem(item.id)}
                    className="inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-xs font-medium text-[var(--ft-ink-muted)] hover:bg-[var(--ft-danger-soft)] hover:text-[var(--ft-danger)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>

        <aside className="ft-card p-5 space-y-4 lg:sticky lg:top-24">
          <h2 className="text-base font-bold text-[var(--ft-ink)]">Order Summary</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-[var(--ft-ink-muted)]">Subtotal</dt>
              <dd className="font-semibold text-[var(--ft-ink)]">{formatINR(cart.subtotalPaise)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--ft-ink-muted)]">Shipping (Demo)</dt>
              <dd className="font-semibold text-[var(--ft-success)]">Free</dd>
            </div>
            <div className="flex justify-between border-t border-[var(--ft-border)] pt-2.5 text-base font-bold">
              <dt>Total</dt>
              <dd>{formatINR(cart.totalPaise)}</dd>
            </div>
          </dl>

          <Button size="lg" className="w-full" disabled={cart.hasIssues} asChild={!cart.hasIssues}>
            {cart.hasIssues ? (
              <span>Resolve warnings to checkout</span>
            ) : (
              <Link href="/checkout">Proceed to Mock Checkout</Link>
            )}
          </Button>
          <Button variant="ghost" size="sm" className="w-full" asChild>
            <Link href="/catalog">Continue shopping</Link>
          </Button>
          <p className="text-[11px] text-[var(--ft-ink-subtle)] text-center">
            No real payment card is collected. Cart contents persist in PostgreSQL.
          </p>
        </aside>
      </div>
    </div>
  );
}
