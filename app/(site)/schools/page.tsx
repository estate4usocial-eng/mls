import type { Metadata } from "next";
import { Suspense } from "react";
import { Eyebrow } from "@/components/ui/Badge";
import { SchoolsDirectory } from "@/components/schools/SchoolsDirectory";

export const metadata: Metadata = {
  title: "Schools",
  description:
    "Search Ontario schools by name and find nearby homes. EQAO results from the Ministry of Education open file.",
  alternates: { canonical: "/schools" },
};

export default function SchoolsPage() {
  return (
    <>
      <header className="relative isolate overflow-hidden bg-navy">
        <div
          className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_85%_0%,rgba(201,169,106,0.22),transparent_55%),radial-gradient(ellipse_at_0%_100%,rgba(255,255,255,0.06),transparent_50%)]"
          aria-hidden
        />
        <div className="container-page pb-24 pt-12 sm:pb-28 sm:pt-16">
          <Eyebrow>Schools &amp; families</Eyebrow>
          <h1 className="mt-3 max-w-2xl text-display text-white">Find homes near great GTA schools</h1>
          <p className="mt-4 max-w-xl text-body leading-relaxed text-white/70">
            Compare secondary schools by their published EQAO results, then see the homes for sale around any school
            in one click.
          </p>
        </div>
      </header>

      <div className="bg-surface-alt">
        <div className="container-page pb-14">
          {/* The directory reads its filters from the URL (useSearchParams). */}
          <Suspense fallback={<div className="relative -mt-16 h-48 rounded-surface border border-line bg-surface sm:-mt-20" />}>
            <SchoolsDirectory />
          </Suspense>
        </div>
      </div>
    </>
  );
}
