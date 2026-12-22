"use client";

import * as React from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ShieldAlert } from "lucide-react";
import { apiRequest, ApiClientError } from "@/lib/api-client";
import { formatINR } from "@/lib/currency";
import type { CartDTO, OrderDTO } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/fields";
import { ProductImage } from "@/components/product-image";
import { useToast } from "@/components/providers";

interface CheckoutClientProps {
  initialCart: CartDTO;
  defaultName: string;
}

function makeIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `chk_${crypto.randomUUID()}`;
  }
  return `chk_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

export function CheckoutClient({ initialCart, defaultName }: CheckoutClientProps) {
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const [cart, setCart] = React.useState<CartDTO>(initialCart);
  const [shippingName, setShippingName] = React.useState(defaultName);
  const [shippingCity, setShippingCity] = React.useState("Bengaluru");
  const [shippingNote, setShippingNote] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [completedOrder, setCompletedOrder] = React.useState<OrderDTO | null>(null);

  // Keep a stable idempotency key for the logical checkout attempt so retries/timeouts
  // NEVER create duplicate orders!
  const idempotencyKeyRef = React.useRef<string>(makeIdempotencyKey());

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const res = await apiRequest<{ order: OrderDTO; idempotentReplay: boolean }>(
        "/api/checkout",
        {
          method: "POST",
          body: JSON.stringify({
            expectedCartVersion: cart.version,
            expectedTotalPaise: cart.totalPaise,
            idempotencyKey: idempotencyKeyRef.current,
            shippingName: shippingName.trim(),
            shippingCity: shippingCity.trim(),
            shippingNote: shippingNote.trim() || undefined,
          }),
        },
      );

      setCompletedOrder(res.order);
      await queryClient.invalidateQueries({ queryKey: ["cart"] });
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      await queryClient.invalidateQueries({ queryKey: ["orders"] });
      notify({
        title: res.idempotentReplay ? "Order already confirmed" : "Mock order placed!",
        description: `Order ${res.order.orderNumber} recorded.`,
        tone: "success",
      });
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (
          err.code === "PRICE_CHANGED_CONFLICT" ||
          err.code === "CART_VERSION_CONFLICT" ||
          err.code === "INSUFFICIENT_STOCK"
        ) {
          // Refresh authoritative cart state so shopper reviews the updated total/items.
          // Generate a new key only after a deliberate conflict rejection where no order was created.
          try {
            const refreshed = await apiRequest<CartDTO>("/api/cart");
            setCart(refreshed);
            idempotencyKeyRef.current = makeIdempotencyKey();
          } catch {
            // Keep existing state if refresh fails
          }
        }
        setError(err.message);
      } else {
        // On network timeout/error, intentionally keep the SAME idempotencyKey for retry!
        setError(
          "We could not confirm the request. Click Place Mock Order again — your retry key prevents duplicate orders.",
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (completedOrder) {
    return (
      <div className="mx-auto max-w-2xl ft-card p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--ft-success-soft)] text-[var(--ft-success)] shrink-0">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <Badge tone="success">Mock Order Confirmed</Badge>
            <h1 className="mt-2 text-2xl font-bold text-[var(--ft-ink)]">
              Order {completedOrder.orderNumber}
            </h1>
            <p className="mt-1 text-sm text-[var(--ft-ink-muted)]">
              Your mock order is saved in PostgreSQL with immutable price and size snapshots. You can submit simulated post-delivery fit feedback on the order details page.
            </p>
          </div>
        </div>

        <ul className="divide-y divide-[var(--ft-border)] border-y border-[var(--ft-border)]">
          {completedOrder.items.map((item) => (
            <li key={item.id} className="py-3 flex items-center justify-between gap-3 text-sm">
              <div>
                <p className="font-semibold text-[var(--ft-ink)]">{item.productNameSnapshot}</p>
                <p className="text-xs text-[var(--ft-ink-muted)]">
                  Size {item.sizeSnapshot} · Qty {item.quantity}
                </p>
              </div>
              <span className="font-bold text-[var(--ft-ink)]">
                {formatINR(item.lineTotalPaiseSnapshot)}
              </span>
            </li>
          ))}
        </ul>

        <div className="flex items-center justify-between text-base font-bold">
          <span>Total Paid (Mock)</span>
          <span>{formatINR(completedOrder.totalPaise)}</span>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button size="lg" asChild>
            <Link href={`/orders/${completedOrder.id}`}>
              View Order &amp; Submit Fit Feedback
            </Link>
          </Button>
          <Button size="lg" variant="outline" asChild>
            <Link href="/orders">All Orders</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-lg ft-card p-8 text-center space-y-4">
        <h1 className="text-xl font-bold text-[var(--ft-ink)]">Nothing to check out</h1>
        <p className="text-sm text-[var(--ft-ink-muted)]">Your cart is currently empty.</p>
        <Button asChild>
          <Link href="/builder">Build a Look</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#fed7aa] bg-[var(--ft-warning-soft)] p-4 flex items-start gap-3">
        <ShieldAlert className="h-5 w-5 text-[var(--ft-warning)] shrink-0 mt-0.5" />
        <div className="text-xs text-[var(--ft-warning)]">
          <p className="font-bold">Mock Checkout (Hackathon Demo)</p>
          <p className="mt-0.5">
            No real payment card details are collected and no shipment will occur. Inventory decrements transactionally in PostgreSQL using idempotent checkout protection.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-2">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ft-ink)]">
          Mock Checkout
        </h1>
        <Link href="/cart" className="text-sm font-medium text-[var(--ft-brand)] hover:underline py-1">
          Back to Cart
        </Link>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-[#fecaca] bg-[var(--ft-danger-soft)] p-4 text-sm text-[var(--ft-danger)]"
        >
          {error}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.9fr] lg:items-start">
        <form onSubmit={handlePlaceOrder} className="ft-card p-6 space-y-4">
          <h2 className="text-base font-bold text-[var(--ft-ink)]">Delivery Label (Mock)</h2>

          <div>
            <Label htmlFor="chk-name">Recipient Name</Label>
            <Input
              id="chk-name"
              required
              minLength={2}
              maxLength={80}
              autoComplete="name"
              value={shippingName}
              onChange={(e) => setShippingName(e.target.value)}
              className="mt-1"
            />
          </div>

          <div>
            <Label htmlFor="chk-city">City</Label>
            <Input
              id="chk-city"
              required
              minLength={2}
              maxLength={80}
              autoComplete="address-level2"
              value={shippingCity}
              onChange={(e) => setShippingCity(e.target.value)}
              className="mt-1"
            />
          </div>

          <div>
            <Label htmlFor="chk-note">Note (Optional)</Label>
            <Textarea
              id="chk-note"
              maxLength={240}
              placeholder="Optional demo note"
              value={shippingNote}
              onChange={(e) => setShippingNote(e.target.value)}
              className="mt-1"
            />
          </div>

          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={submitting || cart.hasIssues}
          >
            {submitting
              ? "Placing mock order..."
              : `Place Mock Order · ${formatINR(cart.totalPaise)}`}
          </Button>
          <p className="text-[11px] text-[var(--ft-ink-subtle)]">
            Expected total and cart version are verified server-side before committing.
          </p>
        </form>

        <aside className="ft-card p-5 space-y-4">
          <h2 className="text-base font-bold text-[var(--ft-ink)]">
            Items ({cart.itemCount})
          </h2>
          <ul className="space-y-3">
            {cart.items.map((item) => (
              <li key={item.id} className="flex gap-3 items-center">
                <ProductImage
                  src={item.image}
                  alt={item.imageAlt}
                  className="h-16 w-14 rounded-lg shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-[var(--ft-ink)] truncate">
                    {item.productName}
                  </p>
                  <p className="text-[11px] text-[var(--ft-ink-muted)]">
                    Size {item.sizeLabel === "ONE_SIZE" ? "One Size" : item.sizeLabel} · Qty {item.quantity}
                  </p>
                  {item.warning ? (
                    <p className="text-[11px] text-[var(--ft-danger)]">{item.warning}</p>
                  ) : null}
                </div>
                <span className="text-xs font-bold text-[var(--ft-ink)] shrink-0">
                  {formatINR(item.lineTotalPaise)}
                </span>
              </li>
            ))}
          </ul>

          <dl className="space-y-2 border-t border-[var(--ft-border)] pt-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-[var(--ft-ink-muted)]">Subtotal</dt>
              <dd className="font-semibold">{formatINR(cart.subtotalPaise)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--ft-ink-muted)]">Shipping (Demo)</dt>
              <dd className="font-semibold text-[var(--ft-success)]">Free</dd>
            </div>
            <div className="flex justify-between border-t border-[var(--ft-border)] pt-2 text-base font-bold">
              <dt>Total</dt>
              <dd>{formatINR(cart.totalPaise)}</dd>
            </div>
          </dl>
        </aside>
      </div>
    </div>
  );
}
