"use client";

import Link from "next/link";
import { Section } from "@/components/ui/Section";
import { NewsCard } from "@/components/news/NewsCard";
import { GTA_NEWS_MORE_HREF } from "@/lib/api/gtaNews";
import type { HomeNewsArticle } from "@/lib/api/homeForms";
import { fetchJson } from "@/lib/queries/fetcher";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import { textOf } from "@/lib/site/read";
import { NewsletterForm } from "./NewsletterForm";

/**
 * Daily news — Studio-curated headlines only (no live third-party feed).
 */
export function DailyNews({ content }: { content?: Record<string, unknown> }) {
  const { data: news = null } = useMlsQuery<HomeNewsArticle[] | null>(
    ["home", "news"],
    async () => {
      const body = await fetchJson<{ results?: HomeNewsArticle[] }>("/api/home/news?limit=4", {
        fallback: "Could not load news.",
      });
      const rows = Array.isArray(body?.results) ? body.results : [];
      return rows.length > 0 ? rows : null;
    },
    null,
  );
  const articles = news && news.length > 0 ? news : null;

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
      {articles ? (
        <ul className={articles.length >= 4 ? GRID : "mb-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3"}>
          {articles.map((article) => (
            <li key={article.id}>
              <NewsCard article={article} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="mb-10 rounded-surface border border-line bg-surface px-6 py-10 text-center">
          <p className="text-small text-ink-muted">
            No headlines yet.{" "}
            <Link href={GTA_NEWS_MORE_HREF} className="font-medium text-navy hover:underline">
              Check All News
            </Link>{" "}
            soon.
          </p>
        </div>
      )}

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
