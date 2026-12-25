import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ListingsPageBody } from "@/components/property/ListingsPageBody";
import { getCurrentUser } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Assignment sales",
  description: "Preconstruction assignments across the Greater Toronto Area by asking price, home type and occupancy.",
  alternates: { canonical: "/assignments" },
};

/**
 * Assignment sales: the listings page UI scoped to this inventory. The transaction
 * stays in the URL (the filters and results read it from there), so a link
 * without it, or with another transaction, is put right first.
 */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const tx = params.transaction_type;
  if (tx !== "assignment") {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (key === "transaction_type" || key === "tx" || value === undefined) continue;
      if (Array.isArray(value)) value.forEach((entry) => search.append(key, entry));
      else search.append(key, value);
    }
    search.set("transaction_type", "assignment");
    redirect(`/assignments?${search.toString()}`);
  }
  const user = await getCurrentUser();
  return <ListingsPageBody params={params} isStaff={Boolean(user?.isStaff)} />;
}
