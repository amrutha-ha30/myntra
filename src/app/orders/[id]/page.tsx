import { notFound, redirect } from "next/navigation";
import { getActiveUser } from "@/lib/session";
import { getOrderById } from "@/server/services/order.service";
import { AppError } from "@/lib/api-response";
import { OrderDetailClient } from "@/components/orders/order-detail-client";

export const dynamic = "force-dynamic";

export const metadata = { title: "Order Details" };

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getActiveUser();
  if (!user) {
    const { id } = await params;
    redirect(`/sign-in?next=${encodeURIComponent(`/orders/${id}`)}`);
  }

  const { id } = await params;
  let order;
  try {
    order = await getOrderById(user.id, id);
  } catch (err) {
    if (err instanceof AppError && err.status === 404) {
      notFound();
    }
    throw err;
  }

  return <OrderDetailClient initialOrder={order} />;
}
