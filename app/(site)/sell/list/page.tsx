import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { ListPropertyHero } from "@/components/sell/ListPropertyHero";
import { ListingWizard } from "@/components/sell/ListingWizard";
import type { ListingFormPrefs } from "@/components/sell/form";
import { getQueryClient, getServerSession, prefetchSubmission } from "@/lib/queries/server";

export const metadata: Metadata = {
  title: "List your assignment",
  description: "Submit a pre-construction assignment for review.",
  robots: { index: false, follow: true },
};

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function prefsFromSearch(
  params: Record<string, string | string[] | undefined>,
): ListingFormPrefs {
  // Only pre-construction assignments are listed here; sale and rent owners
  // go through the market analysis enquiry on /sell instead.
  return {
    purpose: "assignment",
    address_line_1: firstParam(params.address).trim() || undefined,
    city: firstParam(params.city).trim() || undefined,
    postal_code: firstParam(params.postal).trim() || undefined,
  };
}

/**
 * /sell/list — thin server wrapper for the assignment listing form. `?id=`
 * and the address handoff are read here and passed down (no client useSearchParams / Suspense).
 */
export default async function ListPropertyPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const raw = firstParam(params.id);
  const parsed = raw ? Number.parseInt(raw, 10) : NaN;
  const submissionId = Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  const prefs = prefsFromSearch(params);

  const client = getQueryClient();
  if (submissionId !== null) {
    const session = await getServerSession();
    if (session) await prefetchSubmission(client, session, submissionId);
  }

  return (
    <>
      <ListPropertyHero />

      <section className="overflow-x-clip bg-surface pb-10 pt-5 sm:pb-12 sm:pt-6">
        <div className="container-page min-w-0 max-w-full">
          <HydrationBoundary state={dehydrate(client)}>
            <ListingWizard submissionId={submissionId} prefs={prefs} />
          </HydrationBoundary>
        </div>
      </section>
    </>
  );
}
