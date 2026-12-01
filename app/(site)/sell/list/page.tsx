import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import Image from "next/image";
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

const HERO_IMAGE = "/images/home/modern-toronto-residence.png";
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
      <section className="border-b border-line bg-surface-alt">
        <div className="container-page flex items-center justify-between gap-6 py-5 sm:py-6">
          <div className="min-w-0 max-w-xl">
            <Eyebrow>List with HomeAtlas</Eyebrow>
            <h1 className="mt-1.5 text-h1 text-ink">List your property or assignment</h1>
            <p className="mt-1.5 text-small text-ink-muted">
              About five minutes. Every submission is reviewed by our team before it goes live.
            </p>
          </div>
          <div className="relative hidden h-24 w-40 shrink-0 overflow-hidden rounded-control border border-line sm:block lg:h-28 lg:w-48">
            <Image
              src={HERO_IMAGE}
              alt="Modern Toronto residence"
              fill
              priority
              sizes="192px"
              className="object-cover object-center"
            />
          </div>
        </div>
      </section>

      <section className="bg-surface pb-10 pt-5 sm:pb-12 sm:pt-6">
        <div className="container-page">
          <HydrationBoundary state={dehydrate(client)}>
            <ListingWizard submissionId={submissionId} prefs={prefs} />
          </HydrationBoundary>
        </div>
      </section>
    </>
  );
}
