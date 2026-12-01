import type { Metadata } from "next";
import { Suspense } from "react";
import {
  AssignmentsGridSkeleton,
  AssignmentsResults,
} from "@/components/assignments/AssignmentsResults";
import { NavChip } from "@/components/navigation/NavChip";
import { PendingContent, PendingNavigationProvider } from "@/components/navigation/PendingNavigation";
import { Eyebrow } from "@/components/ui/Badge";
import { LinkButton } from "@/components/ui/Button";
import { getPublicAssignments } from "@/lib/api/assignments";

export const metadata: Metadata = {
  title: "Exclusive pre-construction assignments",
  description:
    "Buy a pre-construction condo or home before it closes. Assignment sales listed directly by owners, agents and builders across the GTA.",
  alternates: { canonical: "/assignments" },
};

export const revalidate = 300;

const PRICE_OPTIONS = [
  { label: "Any price", max: undefined },
  { label: "Under $600K", max: 600_000 },
  { label: "Under $800K", max: 800_000 },
  { label: "Under $1M", max: 1_000_000 },
  { label: "Under $1.5M", max: 1_500_000 },
] as const;

type Params = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

async function loadAvailableCities(): Promise<string[]> {
  try {
    const page = await getPublicAssignments({ page: 1, pageSize: 1 }, { cache: "no-store" });
    return page.availableCities;
  } catch {
    return [];
  }
}

/**
 * Exclusive Assignments (scope #13, like Housing.com's owner listings):
 * approved assignment sales submitted through /sell/list. Filters live in the
 * URL so every view is shareable and crawlable. City chips come from the live
 * `available_cities` feed — never from hardcoded demo inventory.
 */
export default async function AssignmentsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const availableCities = await loadAvailableCities();
  const cityParam = first(params.city)?.trim();
  const city = cityParam
    ? availableCities.find((option) => option.toLowerCase() === cityParam.toLowerCase())
    : undefined;
  const priceMax = PRICE_OPTIONS.find((o) => String(o.max) === first(params.priceMax))?.max;
  const page = Math.max(1, Number(first(params.page)) || 1);

  const href = (next: { city?: string | null; priceMax?: number | null; page?: number }) => {
    const query = new URLSearchParams();
    const nextCity = next.city === undefined ? city : next.city;
    const nextPrice = next.priceMax === undefined ? priceMax : next.priceMax;
    if (nextCity) query.set("city", nextCity);
    if (nextPrice) query.set("priceMax", String(nextPrice));
    if (next.page && next.page > 1) query.set("page", String(next.page));
    const qs = query.toString();
    return qs ? `/assignments?${qs}` : "/assignments";
  };

  return (
    <PendingNavigationProvider>
      <header className="border-b border-line bg-surface-alt py-8 sm:py-12">
        <div className="container-page">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <Eyebrow>Exclusive listings</Eyebrow>
              <h1 className="mt-3 text-h1 text-ink">Pre-construction assignments</h1>
              <p className="mt-2 max-w-2xl text-small text-ink-muted">
                Take over a pre-construction purchase before it closes. Listed directly by owners,
                agents and builders, and reviewed by our team before they go live.
              </p>
            </div>
            <LinkButton href="/sell/list?purpose=assignment" variant="accent" size="md">
              List your assignment free
            </LinkButton>
          </div>

          <nav aria-label="Filter by city" className="mt-6 flex flex-wrap gap-2">
            <NavChip href={href({ city: null, page: 1 })} current={!city} scroll={false}>
              All cities
            </NavChip>
            {availableCities.map((option) => (
              <NavChip
                key={option}
                href={href({ city: option, page: 1 })}
                current={option === city}
                scroll={false}
              >
                {option}
              </NavChip>
            ))}
          </nav>
          <nav aria-label="Filter by price" className="mt-3 flex flex-wrap gap-2">
            {PRICE_OPTIONS.map((option) => (
              <NavChip
                key={option.label}
                href={href({ priceMax: option.max ?? null, page: 1 })}
                current={option.max === priceMax}
                scroll={false}
              >
                {option.label}
              </NavChip>
            ))}
          </nav>
        </div>
      </header>

      <div className="container-page py-10">
        <PendingContent fallback={<AssignmentsGridSkeleton />}>
          <Suspense key={`${city}-${priceMax}-${page}`} fallback={<AssignmentsGridSkeleton />}>
            <AssignmentsResults city={city} priceMax={priceMax} page={page} />
          </Suspense>
        </PendingContent>
      </div>
    </PendingNavigationProvider>
  );
}
