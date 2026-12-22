import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { getSessionUser } from "@/lib/session";
import { getStoreInsights } from "@/server/services/insights.service";
import { InsightsClient } from "@/components/insights/insights-client";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export const metadata = { title: "Store Insights" };

export default async function InsightsPage() {
  // Strict server-side authentication and ADMIN role check — no demo bypass.
  const user = await getSessionUser();
  if (!user) {
    redirect("/sign-in?next=%2Finsights");
  }

  if (user.role !== "ADMIN") {
    return (
      <div className="ft-card mx-auto max-w-lg p-8 text-center my-12 space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--ft-danger-soft)] text-[var(--ft-danger)]">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-[var(--ft-ink)]">Administrator access required</h1>
        <p className="text-sm text-[var(--ft-ink-muted)]">
          Store Insights is restricted to administrator accounts. Your current role is {user.role}.
        </p>
        <Button asChild>
          <Link href="/catalog">Return to Catalog</Link>
        </Button>
      </div>
    );
  }

  const initialData = await getStoreInsights(true);
  return <InsightsClient initialData={initialData} />;
}
