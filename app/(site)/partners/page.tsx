import type { Metadata } from "next";
import { PartnersIndex } from "@/components/partners/PartnersIndex";
import { Eyebrow } from "@/components/ui/Badge";
import { getPartners } from "@/lib/api/home";

export const metadata: Metadata = {
  title: "Trusted partners",
  description:
    "Mortgage, legal, inspection, insurance, and moving professionals in the HomeAtlas trusted network.",
  alternates: { canonical: "/partners" },
};

export const revalidate = 300;

export default async function PartnersPage() {
  const partners = (await getPartners()) ?? [];

  return (
    <>
      <header className="border-b border-line bg-surface-alt py-8 sm:py-12">
        <div className="container-page">
          <Eyebrow>Your real estate network</Eyebrow>
          <h1 className="mt-3 text-h1 text-ink">Trusted partners</h1>
          <p className="mt-2 max-w-2xl text-small text-ink-muted">
            Professionals we connect you with for mortgage, legal, inspection, insurance, moving, and more —
            so every step of your real estate journey stays seamless.
          </p>
        </div>
      </header>

      <div className="container-page py-8 sm:py-10">
        <PartnersIndex partners={partners} />
      </div>
    </>
  );
}
