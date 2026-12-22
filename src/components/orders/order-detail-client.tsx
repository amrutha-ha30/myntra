"use client";

import * as React from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, MessageSquare } from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { formatDateShort, formatINR } from "@/lib/currency";
import { FIT_OUTCOME_LABELS, RETURN_REASON_LABELS } from "@/lib/constants";
import type { FitFeedbackDTO, FitOutcome, OrderDTO, OrderItemDTO, ReturnReason } from "@/types";
import { ProductImage } from "@/components/product-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label, SelectNative, Textarea } from "@/components/ui/fields";
import { useToast } from "@/components/providers";

const FIT_OUTCOMES: FitOutcome[] = [
  "JUST_RIGHT",
  "TOO_TIGHT",
  "TOO_LOOSE",
  "TOO_SHORT",
  "TOO_LONG",
  "NOT_TRIED",
];

const RETURN_REASONS: ReturnReason[] = ["SIZE", "STYLE", "QUALITY", "OTHER"];

function ItemFeedbackForm({
  item,
  onSaved,
}: {
  item: OrderItemDTO;
  onSaved: (orderItemId: string, feedback: FitFeedbackDTO) => void;
}) {
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const [fitOutcome, setFitOutcome] = React.useState<FitOutcome>(
    item.feedback?.fitOutcome ?? "JUST_RIGHT",
  );
  const [wouldReturn, setWouldReturn] = React.useState<boolean>(
    item.feedback?.wouldReturn ?? false,
  );
  const [returnReason, setReturnReason] = React.useState<ReturnReason>(
    item.feedback?.returnReason ?? "SIZE",
  );
  const [comment, setComment] = React.useState<string>(item.feedback?.comment ?? "");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [editing, setEditing] = React.useState(item.feedback === null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const saved = await apiRequest<FitFeedbackDTO>(
        `/api/order-items/${item.id}/feedback`,
        {
          method: "PUT",
          body: JSON.stringify({
            fitOutcome,
            wouldReturn,
            returnReason: wouldReturn ? returnReason : null,
            comment: comment.trim() || undefined,
          }),
        },
      );
      onSaved(item.id, saved);
      setEditing(false);
      await queryClient.invalidateQueries({ queryKey: ["insights"] });
      notify({
        title: "Fit feedback recorded",
        description: "Recorded for Store Insights aggregation (no automated model training).",
        tone: "success",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save feedback.");
    } finally {
      setSaving(false);
    }
  };

  if (!editing && item.feedback) {
    return (
      <div className="rounded-xl border border-[#bbf7d0] bg-[var(--ft-success-soft)] p-3.5 text-xs space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold text-[var(--ft-success)] flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Feedback saved: {FIT_OUTCOME_LABELS[item.feedback.fitOutcome]}
          </p>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="font-semibold text-[var(--ft-ink)] underline cursor-pointer"
          >
            Edit response
          </button>
        </div>
        <p className="text-[var(--ft-ink-muted)]">
          Would return: <strong className="text-[var(--ft-ink)]">{item.feedback.wouldReturn ? "Yes" : "No"}</strong>
          {item.feedback.wouldReturn && item.feedback.returnReason
            ? ` (${RETURN_REASON_LABELS[item.feedback.returnReason]})`
            : ""}
        </p>
        {item.feedback.comment ? (
          <p className="text-[var(--ft-ink)] italic">&ldquo;{item.feedback.comment}&rdquo;</p>
        ) : null}
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-[var(--ft-border)] bg-[var(--ft-bg)] p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold text-[var(--ft-ink)] flex items-center gap-1.5">
          <MessageSquare className="h-3.5 w-3.5 text-[var(--ft-brand)]" />
          Simulated Post-Delivery Fit Feedback
        </p>
        <Badge tone="neutral">Demo feedback</Badge>
      </div>

      {error ? (
        <p role="alert" className="text-xs font-medium text-[var(--ft-danger)]">
          {error}
        </p>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <Label htmlFor={`fb-outcome-${item.id}`}>How did it fit?</Label>
          <SelectNative
            id={`fb-outcome-${item.id}`}
            value={fitOutcome}
            onChange={(e) => setFitOutcome(e.target.value as FitOutcome)}
            className="mt-1"
          >
            {FIT_OUTCOMES.map((o) => (
              <option key={o} value={o}>{FIT_OUTCOME_LABELS[o]}</option>
            ))}
          </SelectNative>
        </div>

        <div className="flex flex-col justify-end">
          <label className="flex items-center gap-2 h-10 px-3 rounded-lg border border-[var(--ft-border-strong)] bg-white text-xs font-medium text-[var(--ft-ink)] cursor-pointer">
            <input
              type="checkbox"
              checked={wouldReturn}
              onChange={(e) => setWouldReturn(e.target.checked)}
              className="h-4 w-4 accent-[var(--ft-brand)]"
            />
            Would you return this item?
          </label>
        </div>
      </div>

      {wouldReturn ? (
        <div className="max-w-xs">
          <Label htmlFor={`fb-reason-${item.id}`}>Return Reason</Label>
          <SelectNative
            id={`fb-reason-${item.id}`}
            value={returnReason}
            onChange={(e) => setReturnReason(e.target.value as ReturnReason)}
            className="mt-1"
          >
            {RETURN_REASONS.map((r) => (
              <option key={r} value={r}>{RETURN_REASON_LABELS[r]}</option>
            ))}
          </SelectNative>
        </div>
      ) : null}

      <div>
        <Label htmlFor={`fb-comment-${item.id}`}>Optional Note (max 500 chars)</Label>
        <Textarea
          id={`fb-comment-${item.id}`}
          maxLength={500}
          placeholder="e.g. Snug across shoulders, size up next time"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          className="mt-1 min-h-[64px]"
        />
      </div>

      <div className="flex items-center gap-2">
        <Button type="submit" size="sm" disabled={saving}>
          {saving ? "Saving..." : item.feedback ? "Update Feedback" : "Submit Fit Feedback"}
        </Button>
        {item.feedback ? (
          <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}

export function OrderDetailClient({ initialOrder }: { initialOrder: OrderDTO }) {
  const [order, setOrder] = React.useState<OrderDTO>(initialOrder);

  const handleSaved = (orderItemId: string, feedback: FitFeedbackDTO) => {
    setOrder((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.id === orderItemId ? { ...item, feedback } : item,
      ),
    }));
  };

  return (
    <div className="space-y-6">
      <nav aria-label="Breadcrumb">
        <Link
          href="/orders"
          className="inline-flex items-center gap-1.5 py-1 text-sm font-medium text-[var(--ft-ink-muted)] hover:text-[var(--ft-brand)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Orders
        </Link>
      </nav>

      <div className="ft-card p-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="success">Mock Order Confirmed</Badge>
            {order.isSeedData ? <Badge tone="warning">Seeded Demo Order</Badge> : null}
          </div>
          <h1 className="mt-2 text-2xl font-bold text-[var(--ft-ink)]">
            {order.orderNumber}
          </h1>
          <p className="mt-1 text-xs text-[var(--ft-ink-muted)]">
            Placed {formatDateShort(order.createdAt)} · Shipped to (Mock): {order.shippingName ?? "—"}, {order.shippingCity ?? "—"}
          </p>
          <p className="mt-1 text-[11px] text-[var(--ft-ink-subtle)]">
            Simulated post-delivery feedback is enabled immediately for hackathon demonstration. No real shipment occurred.
          </p>
        </div>
        <div className="sm:text-right">
          <p className="text-xs text-[var(--ft-ink-subtle)]">Order Total (Snapshot)</p>
          <p className="text-2xl font-bold text-[var(--ft-ink)]">{formatINR(order.totalPaise)}</p>
        </div>
      </div>

      <div className="space-y-4">
        {order.items.map((item) => (
          <article key={item.id} className="ft-card p-5 space-y-4">
            <div className="flex gap-4">
              <Link href={`/products/${item.productSlugSnapshot}`} className="shrink-0">
                <ProductImage
                  src={item.imageSnapshot}
                  alt={item.productNameSnapshot}
                  className="h-24 w-20 rounded-lg"
                />
              </Link>
              <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ft-ink-subtle)]">
                    {item.brandSnapshot}
                  </p>
                  <Link
                    href={`/products/${item.productSlugSnapshot}`}
                    className="text-sm font-bold text-[var(--ft-ink)] hover:text-[var(--ft-brand)]"
                  >
                    {item.productNameSnapshot}
                  </Link>
                  <p className="mt-1 text-xs text-[var(--ft-ink-muted)]">
                    Purchased size: <strong className="text-[var(--ft-ink)]">{item.sizeSnapshot}</strong> · Qty {item.quantity} · {formatINR(item.unitPricePaiseSnapshot)} each
                  </p>
                </div>
                <p className="text-sm font-bold text-[var(--ft-ink)] shrink-0">
                  {formatINR(item.lineTotalPaiseSnapshot)}
                </p>
              </div>
            </div>

            <ItemFeedbackForm item={item} onSaved={handleSaved} />
          </article>
        ))}
      </div>
    </div>
  );
}
