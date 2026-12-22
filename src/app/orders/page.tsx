import Link from "next/link";
import { redirect } from "next/navigation";
import { Package } from "lucide-react";
import { getActiveUser } from "@/lib/session";
import { listUserOrders } from "@/server/services/order.service";
import { formatDateShort, formatINR } from "@/lib/currency";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";

export const dynamic = "force-dynamic";

export const metadata = { title: "Orders" };

export default async function OrdersPage() {
  const user = await getActiveUser();
  if (!user) {
    redirect("/sign-in?next=%2Forders");
  }

  const orders = await listUserOrders(user.id);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ft-ink)]">
          Order History
        </h1>
        <p className="mt-1 text-sm text-[var(--ft-ink-muted)]">
          Inspect mock orders and submit simulated post-delivery fit feedback for each item.
        </p>
      </div>

      {orders.length === 0 ? (
        <EmptyState
          icon={<Package className="h-5 w-5" />}
          title="No orders yet"
          description="Place a mock order from your cart to unlock item-level fit feedback."
          action={
            <Button asChild>
              <Link href="/builder">Build a Look</Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {orders.map((order) => {
            const feedbackCount = order.items.filter((i) => i.feedback !== null).length;
            return (
              <Link
                key={order.id}
                href={`/orders/${order.id}`}
                className="ft-card p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between hover:border-[var(--ft-brand)] transition-colors"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[var(--ft-ink)]">
                      {order.orderNumber}
                    </span>
                    <Badge tone="success">Mock Confirmed</Badge>
                    {order.isSeedData ? <Badge tone="warning">Seed demo</Badge> : null}
                  </div>
                  <p className="text-xs text-[var(--ft-ink-muted)]">
                    Placed {formatDateShort(order.createdAt)} · {order.items.length} line item{order.items.length === 1 ? "" : "s"} · {feedbackCount}/{order.items.length} fit feedback submitted
                  </p>
                </div>

                <div className="sm:text-right">
                  <p className="text-base font-bold text-[var(--ft-ink)]">
                    {formatINR(order.totalPaise)}
                  </p>
                  <p className="text-xs font-medium text-[var(--ft-brand)]">
                    View details &amp; feedback →
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
