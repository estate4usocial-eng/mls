import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { LinkButton } from "@/components/ui/Button";
import { relativeNewsTime } from "@/components/news/NewsCard";
import type { HomeNewsArticle } from "@/lib/api/homeForms";
import { NewsGlyph } from "@/components/home/sections/contentIcons";
import { summaryParagraphs } from "@/lib/news/summary";
import { cn } from "@/lib/utils/cn";

function publishedLabel(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString("en-CA", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function NewsArticleView({ article }: { article: HomeNewsArticle }) {
  const when = relativeNewsTime(article.published_at);
  const absolute = publishedLabel(article.published_at);
  // The fuller excerpt read from the article page; the feed teaser otherwise.
  const excerpt = summaryParagraphs(article.full_summary ?? "");
  const paragraphs = excerpt.length > 0 ? excerpt : summaryParagraphs(article.summary ?? "");

  return (
    <article className="mx-auto max-w-3xl">
      <div className="mb-6">
        <Link href="/news" className="text-caption font-semibold text-ink-muted hover:text-ink hover:underline">
          ← All news
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {article.tag ? <Badge tone="navy">{article.tag}</Badge> : null}
        {article.origin === "curated" ? <Badge tone="gold">HomeAtlas</Badge> : null}
      </div>

      <h1 className="mt-3 text-h1 text-ink">{article.title}</h1>
      <p className="mt-3 text-small text-ink-muted" title={absolute ?? undefined}>
        {[article.source, when || absolute].filter(Boolean).join(" · ")}
      </p>

      <div className="relative mt-6 overflow-hidden rounded-surface bg-surface-alt">
        {article.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- publisher / Studio images come from arbitrary hosts
          <img
            src={article.image_url}
            alt=""
            className="aspect-video w-full object-cover"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="grid aspect-video place-items-center">
            <NewsGlyph className="h-14 w-14 text-ink-subtle" />
          </div>
        )}
      </div>

      {paragraphs.length > 0 ? (
        <div className="mt-6 space-y-4">
          {paragraphs.map((paragraph, index) => (
            <p
              key={index}
              className={cn(
                "text-body leading-relaxed text-ink",
                excerpt.length > 0 && index === 0 && "font-medium",
              )}
            >
              {paragraph}
            </p>
          ))}
          {excerpt.length > 0 && article.source ? (
            <p className="text-small text-ink-muted">
              Excerpt from {article.source}. The full story continues on the publisher&rsquo;s site.
            </p>
          ) : null}
        </div>
      ) : (
        <p className="mt-6 text-body leading-relaxed text-ink-muted">
          Open the full article from the publisher for the complete story.
        </p>
      )}

      <div className="mt-8 flex flex-wrap gap-3">
        {/^https?:\/\//i.test(article.url) ? (
          <a
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              "inline-flex h-11 items-center justify-center gap-2 rounded-control bg-navy px-5 text-small font-medium text-white transition-colors hover:bg-navy-deep",
            )}
          >
            Read full article ↗
          </a>
        ) : null}
        <LinkButton href="/news" variant="secondary">
          More news
        </LinkButton>
      </div>
    </article>
  );
}
