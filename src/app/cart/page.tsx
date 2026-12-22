import { redirect } from "next/navigation";
import { getActiveUser } from "@/lib/session";
import { getCart } from "@/server/services/cart.service";
import { CartClient } from "@/components/cart/cart-client";

export const dynamic = "force-dynamic";

export const metadata = { title: "Cart" };

export default async function CartPage() {
  const user = await getActiveUser();
  if (!user) {
    redirect("/sign-in?next=%2Fcart");
  }
  const cart = await getCart(user.id);
  return <CartClient initialCart={cart} />;
}
