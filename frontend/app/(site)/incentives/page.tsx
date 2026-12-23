import type { Metadata } from "next";
import { IncentivesIndex } from "@/components/incentives/IncentivesIndex";
import { Eyebrow } from "@/components/ui/Badge";
import { getIncentives } from "@/lib/api/home";

export const metadata: Metadata = {
  title: "Buyer's incentives",
  description:
    "Government programs and financial incentives for GTA homebuyers — rebates, tax savings, and shared equity options.",
  alternates: { canonical: "/incentives" },
};

export const revalidate = 300;

export default async function IncentivesPage() {
  const incentives = (await getIncentives()) ?? [];

  return (
    <>
      <header className="border-b border-line bg-surface-alt py-8 sm:py-12">
        <div className="container-page">
          <Eyebrow>Maximize your savings</Eyebrow>
          <h1 className="mt-3 text-h1 text-ink">Buyer&apos;s incentives</h1>
          <p className="mt-2 max-w-2xl text-small text-ink-muted">
            Government programs and financial incentives available to GTA homebuyers. Confirm eligibility with an
            agent — program amounts change.
          </p>
        </div>
      </header>

      <div className="container-page py-8 sm:py-10">
        <IncentivesIndex incentives={incentives} />
      </div>
    </>
  );
}
