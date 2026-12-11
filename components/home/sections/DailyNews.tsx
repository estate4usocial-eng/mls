"use client";

import { SafeImage } from "@/components/ui/SafeImage";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { Section } from "@/components/ui/Section";
import { NewsCard } from "@/components/news/NewsCard";
import { GTA_NEWS_MORE_HREF } from "@/lib/api/gtaNews";
import type { HomeNewsArticle } from "@/lib/api/homeForms";
import { newsArticles } from "@/lib/home/contentSections";
import { fetchJson } from "@/lib/queries/fetcher";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import { textOf } from "@/lib/site/read";
import { NewsletterForm } from "./NewsletterForm";

/**
 * Daily news — client fetch of the merged curated + live RSS feed.
 */
export function DailyNews({ content }: { content?: Record<string, unknown> }) {
  const { data: news = null } = useMlsQuery<HomeNewsArticle[] | null>(
    ["home", "news"],
    async () => {
      const body = await fetchJson<{ results?: HomeNewsArticle[] }>("/api/home/news?limit=4", {
        fallback: "Could not load news.",
      });
      const rows = Array.isArray(body?.results) ? body.results.filter((row) => Boolean(row.image_url)) : [];
      return rows.length > 0 ? rows : null;
    },
    null,
  );
  const live = news && news.length > 0 ? news : null;

  return (
    <Section
      eyebrow={textOf(content, "eyebrow", "Stay informed")}
      title={textOf(content, "title", "Daily Real Estate & Financial News")}
      description={textOf(
        content,
        "description",
        "Latest updates on GTA housing, mortgage rates, and investment trends",
      )}
      action={{
        label: textOf(content, "actionLabel", "All News"),
        href: textOf(content, "actionHref", GTA_NEWS_MORE_HREF),
      }}
    >
      {live ? <LiveNews articles={live} /> : <SampleNews />}

      <div className="flex flex-col items-start justify-between gap-5 rounded-surface bg-surface-alt p-6 sm:flex-row sm:items-center sm:p-8">
        <div>
          <h3 className="text-h3 text-ink">{textOf(content, "newsletterTitle", "Get Daily Market Updates in Your Inbox")}</h3>
          <p className="mt-1 text-small text-ink-muted">
            {textOf(content, "newsletterDescription", "GTA market news, rate changes, and investment opportunities — every morning.")}
          </p>
        </div>
        <div className="w-full shrink-0 sm:w-auto">
          <NewsletterForm />
        </div>
      </div>
    </Section>
  );
}

const GRID = "mb-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4";

function LiveNews({ articles }: { articles: HomeNewsArticle[] }) {
  return (
    <ul className={articles.length >= 4 ? GRID : "mb-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3"}>
      {articles.map((article) => (
        <li key={article.id}>
          <NewsCard article={article} />
        </li>
      ))}
    </ul>
  );
}

/** Reference sample headlines — only when the live feed has nothing. */
function SampleNews() {
  return (
    <ul className={GRID}>
      {newsArticles.map((article) => (
        <li key={article.title}>
          <Link href="/news" className="group flex h-full flex-col overflow-hidden rounded-control border border-line transition-shadow hover:shadow-card-hover">
            <div className="relative flex h-35 items-center justify-center overflow-hidden bg-surface-alt">
              <SafeImage
                src={article.img}
                alt=""
                fill
                sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                className="object-cover transition-transform duration-500 group-hover:scale-105"
              />
              {article.tag && (
                <Badge tone="navy" className="absolute left-3 top-3">
                  {article.tag}
                </Badge>
              )}
            </div>
            <div className="flex flex-1 flex-col p-4">
              <h3 className="line-clamp-3 text-small font-semibold text-ink">{article.title}</h3>
              <div className="mt-auto flex items-center justify-between pt-3">
                <span className="text-caption text-ink-subtle">{article.time}</span>
                <span className="text-caption font-medium text-gold group-hover:underline">Read →</span>
              </div>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
