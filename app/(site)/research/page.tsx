import type { Metadata } from "next";
import { ResearchCard } from "@/components/resources/ResearchCard";
import { Eyebrow } from "@/components/ui/Badge";
import { EmptyState, ErrorState } from "@/components/ui/States";
import { getResources } from "@/lib/api/resources";
import { getHomepageDocument } from "@/lib/site/load";
import { textOf } from "@/lib/site/read";

export const metadata: Metadata = {
  title: "Research & insights",
  description: "GTA price trends, city insights and housing research from HomeAtlas, all in one place.",
  alternates: { canonical: "/research" },
};

export const revalidate = 300;

/** Every Research & Insights card from Studio → Research: a preview photo and a link. */
export default async function ResearchPage() {
  const [document, cards] = await Promise.all([getHomepageDocument(), getResources(undefined, "research")]);
  const content = document?.sections.find((section) => section.id === "research")?.content;

  return (
    <>
      <header className="border-b border-line bg-surface-alt py-8 sm:py-12">
        <div className="container-page">
          <Eyebrow>{textOf(content, "eyebrow", "Data & research")}</Eyebrow>
          <h1 className="mt-3 text-h1 text-ink">{textOf(content, "title", "Research & Insights")}</h1>
          <p className="mt-2 max-w-2xl text-small text-ink-muted">
            {textOf(content, "description", "Explore useful real estate insights and data for the GTA")}
          </p>
        </div>
      </header>

      <div className="container-page py-8 sm:py-12">
        {cards === null ? (
          <ErrorState
            title="Research unavailable"
            description="We couldn't load this page right now. Please try again in a moment."
          />
        ) : cards.length === 0 ? (
          <EmptyState
            title="Nothing here yet"
            description="New research and insights will appear here as they're published."
          />
        ) : (
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((item) => (
              <li key={item.id}>
                <ResearchCard item={item} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
