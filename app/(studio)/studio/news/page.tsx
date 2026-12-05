import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Clock, ExternalLink, ImageIcon, Newspaper, Rss } from "lucide-react";
import { StudioLinkButton } from "@/components/studio/StudioButton";
import { Banner } from "@/components/studio/ui/Banner";
import { PageHeader } from "@/components/studio/ui/PageHeader";
import { StatCard, StatGrid } from "@/components/studio/ui/StatCard";
import { getGtaRealEstateNews, GTA_NEWS_MORE_HREF } from "@/lib/api/gtaNews";
import type { HomeNewsArticle } from "@/lib/api/homeForms";
import { requireStudioAccess } from "@/lib/auth/session";
import { cn } from "@/lib/utils/cn";
import { formatRelativeTime } from "@/lib/utils/format";

export const metadata: Metadata = { title: "News" };
export const dynamic = "force-dynamic";

function publishedLabel(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString("en-CA", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

/**
 * Read-only preview of the homepage Daily News strip.
 * Headlines come from free GTA real-estate RSS — admins cannot post their own.
 */
export default async function NewsPage() {
  const session = await requireStudioAccess();
  if (!session?.user.isStaff) notFound();

  const articles = await getGtaRealEstateNews(8);

  const sources = new Set(articles.map((a) => a.source).filter(Boolean));
  const withImages = articles.filter((a) => a.image_url).length;
  const newest = articles
    .map((a) => a.published_at)
    .filter((v): v is string => Boolean(v) && !Number.isNaN(Date.parse(v as string)))
    .sort((a, b) => Date.parse(b) - Date.parse(a))[0];

  const googleNewsButton = (
    <StudioLinkButton href={GTA_NEWS_MORE_HREF} target="_blank" rel="noreferrer" variant="secondary" size="md">
      <ExternalLink className="h-4 w-4" aria-hidden />
      Browse Google News
    </StudioLinkButton>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Editorial"
        title="News"
        description="Live GTA / Ontario headlines for the homepage Daily News strip."
        actions={googleNewsButton}
      />

      <Banner tone="info" title="This list is automatic">
        Headlines are pulled from free real-estate RSS feeds and refresh on their own. What you see here is what the
        homepage → Daily Real Estate &amp; Financial News strip shows.
      </Banner>

      <StatGrid>
        <StatCard label="Headlines" value={articles.length} icon={Newspaper} hint="Shown on the homepage strip" />
        <StatCard
          label="Sources"
          value={sources.size}
          icon={Rss}
          hint={sources.size ? [...sources].slice(0, 3).join(", ") : "No feeds responded"}
        />
        <StatCard
          label="Newest"
          value={newest ? formatRelativeTime(newest) : "—"}
          icon={Clock}
          tone="accent"
          hint={newest ? publishedLabel(newest) : "No publish dates"}
        />
        <StatCard label="With photos" value={`${withImages}/${articles.length}`} icon={ImageIcon} hint="Cards with a cover image" />
      </StatGrid>

      <section className="rounded-studio-card border border-studio-line bg-white shadow-studio">
        <div className="flex flex-wrap items-center gap-2 border-b border-studio-line px-4 py-3">
          <h2 className="text-[0.9375rem] font-semibold text-studio-ink">Homepage strip preview</h2>
          <span className="rounded-full bg-studio-chip px-1.5 py-px text-[0.6875rem] font-semibold tabular-nums text-studio-muted">
            {articles.length}
          </span>
          <p className="w-full text-caption text-studio-muted sm:ml-auto sm:w-auto">Click a headline to open the article.</p>
        </div>

        {articles.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-studio-soft text-studio-subtle" aria-hidden>
              <Newspaper className="h-5 w-5" />
            </span>
            <p className="mt-3 text-[1rem] font-semibold text-studio-ink">No headlines right now</p>
            <p className="mx-auto mt-1 max-w-sm text-small text-studio-muted">
              The feeds didn&apos;t return anything. Try again in a few minutes, or browse GTA real-estate news directly.
            </p>
            <div className="mt-4 flex justify-center">{googleNewsButton}</div>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[44rem] border-collapse text-left text-small">
                <thead>
                  <tr className="bg-studio-soft text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-studio-muted">
                    <th scope="col" className="px-4 py-2.5 font-semibold">Headline</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Source</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Published</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-semibold">
                      <span className="sr-only">Open</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-studio-line-soft">
                  {articles.map((article) => (
                    <tr key={article.id} className="group relative transition-colors hover:bg-studio-hover/60">
                      <td className="max-w-0 px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Thumb src={article.image_url} className="h-11 w-16" />
                          <div className="min-w-0">
                            <a
                              href={article.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="line-clamp-1 font-semibold text-studio-ink after:absolute after:inset-0 hover:underline"
                            >
                              {article.title}
                            </a>
                            {article.summary ? (
                              <p className="truncate text-caption text-studio-muted">{article.summary}</p>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <SourceChip article={article} />
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-studio-muted" title={publishedLabel(article.published_at) ?? undefined}>
                        {article.published_at ? formatRelativeTime(article.published_at) : <span className="text-studio-subtle">—</span>}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <ExternalLink
                          className="ml-auto h-3.5 w-3.5 text-studio-subtle transition-colors group-hover:text-studio-ink"
                          aria-hidden
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Phone / small tablet: stacked cards */}
            <ul className="divide-y divide-studio-line-soft md:hidden">
              {articles.map((article) => (
                <li key={article.id} className="relative flex gap-3 p-3">
                  <Thumb src={article.image_url} className="h-16 w-20" />
                  <div className="min-w-0 flex-1">
                    <a
                      href={article.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="line-clamp-2 font-semibold text-studio-ink after:absolute after:inset-0"
                    >
                      {article.title}
                    </a>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <SourceChip article={article} />
                      {article.published_at ? (
                        <span className="text-caption text-studio-muted">{formatRelativeTime(article.published_at)}</span>
                      ) : null}
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap items-center gap-3 border-t border-studio-line-soft px-4 py-3">
              <p className="text-caption text-studio-muted">
                Showing <span className="font-semibold tabular-nums text-studio-ink">1–{articles.length}</span> of{" "}
                <span className="font-semibold tabular-nums text-studio-ink">{articles.length}</span> headline
                {articles.length === 1 ? "" : "s"}
              </p>
              <a
                href={GTA_NEWS_MORE_HREF}
                target="_blank"
                rel="noreferrer"
                className="ml-auto inline-flex items-center gap-1 text-caption font-semibold text-studio-ink-soft hover:text-studio-ink hover:underline"
              >
                Browse more on Google News
                <ExternalLink className="h-3 w-3" aria-hidden />
              </a>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function SourceChip({ article }: { article: HomeNewsArticle }) {
  return article.source ? (
    <span className="inline-flex max-w-[12rem] truncate rounded-full bg-studio-chip px-2.5 py-1 text-caption text-studio-ink-soft">
      {article.source}
    </span>
  ) : (
    <span className="text-studio-subtle">—</span>
  );
}

function Thumb({ src, className }: { src: string | null | undefined; className?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- remote RSS images
    <img src={src} alt="" loading="lazy" className={cn("shrink-0 rounded-lg bg-studio-soft object-cover", className)} />
  ) : (
    <span className={cn("grid shrink-0 place-items-center rounded-lg bg-studio-soft text-studio-subtle", className)} aria-hidden>
      <Newspaper className="h-4 w-4" />
    </span>
  );
}
