import { redirect } from "next/navigation";
import { getActiveUser } from "@/lib/session";
import { getCart } from "@/server/services/cart.service";
import { CheckoutClient } from "@/components/cart/checkout-client";

export const dynamic = "force-dynamic";

export const metadata = { title: "Mock Checkout" };

export default async function CheckoutPage() {
  const user = await getActiveUser();
  if (!user) {
    redirect("/sign-in?next=%2Fcheckout");
  }
  const cart = await getCart(user.id);
  return <CheckoutClient initialCart={cart} defaultName={user.name} />;
}
