import type { Metadata } from "next";
import { NavChip } from "@/components/navigation/NavChip";
import { ResourceCard } from "@/components/resources/ResourceCard";
import { Eyebrow } from "@/components/ui/Badge";
import { EmptyState, ErrorState } from "@/components/ui/States";
import { getResources } from "@/lib/api/resources";

export const metadata: Metadata = {
  title: "Resources & guides",
  description:
    "Buying and selling guides, checklists and reports for GTA home buyers, sellers and investors from HomeAtlas.",
  alternates: { canonical: "/resources" },
};

export const revalidate = 300;

type PageProps = { searchParams: Promise<{ tag?: string | string[] }> };

export default async function ResourcesPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const requested = (Array.isArray(params.tag) ? params.tag[0] : params.tag)?.trim() || null;
  const resources = await getResources();

  const tags = Array.from(
    new Map(
      (resources ?? [])
        .filter((row) => row.tag.trim())
        .map((row) => [row.tag.trim().toLowerCase(), row.tag.trim()] as const),
    ).values(),
  );
  const tag = requested ? (tags.find((name) => name.toLowerCase() === requested.toLowerCase()) ?? requested) : null;
  const shown = tag ? (resources ?? []).filter((row) => row.tag.trim().toLowerCase() === tag.toLowerCase()) : resources;

  return (
    <>
      <header className="border-b border-line bg-surface-alt py-8 sm:py-12">
        <div className="container-page">
          <Eyebrow>Learn more</Eyebrow>
          <h1 className="mt-3 text-h1 text-ink">Resources &amp; guides</h1>
          <p className="mt-2 max-w-2xl text-small text-ink-muted">
            Guides, checklists and reports to read online or download — for buying, selling and investing in the GTA.
          </p>
        </div>
      </header>

      <div className="container-page space-y-8 py-8 sm:py-10">
        {resources === null ? (
          <ErrorState
            title="Resources unavailable"
            description="We couldn't load the guides right now. Please try again in a moment."
          />
        ) : resources.length === 0 ? (
          <EmptyState
            title="No guides yet"
            description="New guides and reports will appear here as they're published."
            action={{ label: "Read our blog", href: "/blog" }}
          />
        ) : (
          <>
            {tags.length > 1 && (
              <nav aria-label="Filter resources by topic" className="flex flex-wrap gap-2">
                <NavChip href="/resources" current={tag === null} scroll={false}>
                  All
                </NavChip>
                {tags.map((name) => (
                  <NavChip
                    key={name}
                    href={`/resources?tag=${encodeURIComponent(name)}`}
                    current={tag?.toLowerCase() === name.toLowerCase()}
                    scroll={false}
                  >
                    {name}
                  </NavChip>
                ))}
              </nav>
            )}
            {shown && shown.length > 0 ? (
              <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {shown.map((resource) => (
                  <li key={resource.id}>
                    <ResourceCard resource={resource} />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                title="Nothing under this topic"
                description="Try another topic, or browse every guide."
                action={{ label: "All resources", href: "/resources" }}
              />
            )}
          </>
        )}
      </div>
    </>
  );
}
