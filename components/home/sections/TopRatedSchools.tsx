import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { SchoolCard } from "@/components/schools/SchoolCard";
import { Section } from "@/components/ui/Section";
import type { OfficialSchool } from "@/lib/api/schools";
import { textOf } from "@/lib/site/read";

const SOURCE_URL = "https://data.ontario.ca/dataset/school-information-and-student-demographics";
const LIVE_DESCRIPTION =
  "Compare GTA secondary schools by their published EQAO results, then see the homes for sale around any of them.";

/**
 * Homepage school cards. Live pages pass Ministry results. The studio preview
 * has no school list, so it does not show the sample ratings stored on the section.
 */
export function TopRatedSchools({
  content,
  schools,
}: {
  content?: Record<string, unknown>;
  schools?: OfficialSchool[];
}) {
  const eyebrow = textOf(content, "eyebrow", "Schools & families");
  const title = "Homes near top GTA schools";

  if (!schools) {
    return (
      <Section
        tone="alt"
        eyebrow={eyebrow}
        title={title}
        description={LIVE_DESCRIPTION}
        action={{ label: "View all", href: "/schools" }}
      >
        <p className="text-small text-ink-muted">
          The public homepage loads these results from the Ministry of Education. Sample ratings are not shown.
        </p>
      </Section>
    );
  }

  return (
    <Section
      tone="alt"
      eyebrow={eyebrow}
      title={title}
      description={LIVE_DESCRIPTION}
      action={{ label: "View all schools", href: "/schools" }}
    >
      {/* Plain GET form: works before hydration and lands on /schools?q=… */}
      <form action="/schools" method="get" role="search" className="mb-6 flex max-w-xl gap-2">
        <label htmlFor="home-school-search" className="sr-only">
          Search schools by name or city
        </label>
        <div className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-control border border-line bg-surface px-4 focus-within:border-navy/50">
          <Search className="size-4 shrink-0 text-ink-muted" aria-hidden />
          <input
            id="home-school-search"
            name="q"
            type="search"
            minLength={2}
            placeholder="Search a school or city, e.g. Markville or Oakville"
            className="min-w-0 flex-1 bg-transparent text-small text-ink outline-none placeholder:text-ink-subtle"
          />
        </div>
        <button
          type="submit"
          className="h-12 shrink-0 rounded-control bg-navy px-5 text-small font-semibold text-white transition-colors hover:bg-navy/90"
        >
          Search
        </button>
      </form>

      {schools.length === 0 ? (
        <p className="text-small text-ink-muted">EQAO results are unavailable right now.</p>
      ) : (
        <>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {schools.map((school) => (
              <li key={school.id}>
                <SchoolCard school={school} compact />
              </li>
            ))}
          </ul>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-caption text-ink-muted">
              EQAO: average of Grade 9 math and the literacy test. Ontario Ministry of Education, 2024–25.{" "}
              <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                Open Government Licence – Ontario
              </a>
              .
            </p>
            <Link
              href="/schools"
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-control border border-navy/20 bg-surface px-4 text-small font-semibold text-navy transition-colors hover:border-navy hover:bg-navy hover:text-white"
            >
              Compare all schools
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </>
      )}
    </Section>
  );
}
