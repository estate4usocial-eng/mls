import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { Eyebrow } from "@/components/ui/Badge";
import { ListingWizard } from "@/components/sell/ListingWizard";
import type { ListingFormPrefs } from "@/components/sell/form";
import type { SubmissionPurpose } from "@/lib/api/listingSubmissions";
import { getQueryClient, getServerSession, prefetchSubmission } from "@/lib/queries/server";

export const metadata: Metadata = {
  title: "List your property",
  description: "Submit a home for sale, a rental or a pre-construction assignment for review.",
  robots: { index: false, follow: true },
};

const PURPOSES = new Set<SubmissionPurpose>(["sale", "rent", "assignment"]);

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function prefsFromSearch(
  params: Record<string, string | string[] | undefined>,
): ListingFormPrefs {
  const purposeRaw = firstParam(params.purpose).trim().toLowerCase();
  const purpose = PURPOSES.has(purposeRaw as SubmissionPurpose)
    ? (purposeRaw as SubmissionPurpose)
    : null;
  return {
    purpose,
    address_line_1: firstParam(params.address).trim() || undefined,
    city: firstParam(params.city).trim() || undefined,
    postal_code: firstParam(params.postal).trim() || undefined,
  };
}

/**
 * /sell/list — thin server wrapper. `?id=` and `?purpose=` / address handoff
 * are read here and passed down (no client useSearchParams / Suspense).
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
      <section className="border-b border-line bg-surface-alt py-10 sm:py-12">
        <div className="container-page">
          <Eyebrow>List with HomeAtlas</Eyebrow>
          <h1 className="mt-3 max-w-2xl text-h1 text-ink">List your property or assignment</h1>
          <p className="mt-2 max-w-xl text-small text-ink-muted">
            About five minutes. Every submission is reviewed by our team before it goes live.
          </p>
        </div>
      </section>
      <section className="bg-surface py-10 sm:py-14">
        <div className="container-page">
          <div className="mx-auto w-full max-w-3xl">
            <HydrationBoundary state={dehydrate(client)}>
              <ListingWizard submissionId={submissionId} prefs={prefs} />
            </HydrationBoundary>
          </div>
        </div>
      </section>
    </>
  );
}
