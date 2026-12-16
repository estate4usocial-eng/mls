import type { Metadata } from "next";
import Link from "next/link";
import {
  BarChart3,
  Building2,
  GraduationCap,
  History,
  PiggyBank,
  TrendingDown,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { ResourceCard } from "@/components/resources/ResourceCard";
import { Eyebrow } from "@/components/ui/Badge";
import { SafeImage } from "@/components/ui/SafeImage";
import { getBlogPosts } from "@/lib/api/blog";
import { getResources } from "@/lib/api/resources";
import { safeFetch } from "@/lib/api/client";
import { researchCards } from "@/lib/home/contentSections";
import { getHomepageDocument } from "@/lib/site/load";
import { listOf, textOf } from "@/lib/site/read";
import { formatDate } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Research & insights",
  description:
    "GTA price trends, city insights, sold-price data, guides and market research from HomeAtlas, all in one place.",
  alternates: { canonical: "/research" },
};

export const revalidate = 900;

type TopicCard = { title: string; description?: string; imageUrl?: string; imageAlt?: string; href: string };

/** Data pages on the site; any already shown as a topic card above is left out. */
const DATA_TOOLS: Array<{ title: string; description: string; href: string; icon: LucideIcon }> = [
  { title: "Price trends", description: "Average prices and days on market by city.", href: "/market-trends", icon: BarChart3 },
  { title: "Cities", description: "Listings, median prices and sales for 86 cities.", href: "/communities", icon: Building2 },
  { title: "Recently sold", description: "What homes nearby actually sold for.", href: "/recently-sold", icon: History },
  {
    title: "Sold below last purchase",
    description: "Homes that sold for less than their previous sale.",
    href: "/sold-below-last-purchase",
    icon: TrendingDown,
  },
  {
    title: "Profitable investments",
    description: "Recent resales with the biggest gains.",
    href: "/profitable-investments",
    icon: PiggyBank,
  },
  { title: "High-return homes", description: "Listings with the strongest rental yield.", href: "/high-return", icon: TrendingUp },
  { title: "Top-rated schools", description: "School rankings to compare neighbourhoods.", href: "/schools", icon: GraduationCap },
];

export default async function ResearchPage() {
  const [document, posts, resources] = await Promise.all([
    getHomepageDocument(),
    safeFetch(getBlogPosts(6), [], "research:posts"),
    getResources(4),
  ]);
  const content = document?.sections.find((section) => section.id === "research")?.content;
  const topics = listOf<TopicCard & { desc?: string; img?: string }>(
    content,
    "items",
    researchCards.map((item) => ({ title: item.title, description: item.desc, imageUrl: item.img, href: item.href })),
  );
  const topicHrefs = new Set(topics.map((topic) => topic.href));
  const tools = DATA_TOOLS.filter((tool) => !topicHrefs.has(tool.href));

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

      <div className="container-page space-y-14 py-8 sm:py-12">
        <section aria-labelledby="research-topics">
          <h2 id="research-topics" className="sr-only">
            Research topics
          </h2>
          <ul className="grid gap-6 sm:grid-cols-3">
            {topics.map((item) => (
              <li key={item.title}>
                <Link
                  href={item.href}
                  className="group block h-full overflow-hidden rounded-control border border-line bg-surface transition-shadow hover:shadow-card-hover"
                >
                  <div className="relative h-45 overflow-hidden">
                    <SafeImage
                      src={item.imageUrl || item.img}
                      alt={item.imageAlt || ""}
                      fill
                      sizes="(min-width: 640px) 33vw, 100vw"
                      className="object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div className="p-5">
                    <h3 className="flex items-center gap-2 text-h3 text-ink">
                      {item.title} <span aria-hidden="true" className="text-gold">→</span>
                    </h3>
                    <p className="mt-1 text-small text-ink-muted">{item.description || item.desc}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {tools.length > 0 && (
          <section aria-labelledby="research-data">
            <h2 id="research-data" className="text-h2 text-ink">
              Explore the data
            </h2>
            <p className="mt-1 text-small text-ink-muted">Live figures from the listings on HomeAtlas, updated daily.</p>
            <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {tools.map(({ title, description, href, icon: Icon }) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="group flex h-full items-start gap-4 rounded-control border border-line bg-surface p-4 transition-colors hover:border-navy"
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-control bg-navy/10 text-navy">
                      <Icon className="h-5 w-5" aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-body font-semibold text-ink group-hover:text-navy">{title}</span>
                      <span className="mt-0.5 block text-small text-ink-muted">{description}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {resources && resources.length > 0 && (
          <section aria-labelledby="research-guides">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 id="research-guides" className="text-h2 text-ink">
                Guides &amp; reports
              </h2>
              <Link href="/resources" className="text-small font-medium text-navy underline-offset-4 hover:underline">
                All resources →
              </Link>
            </div>
            <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {resources.map((resource) => (
                <li key={resource.id}>
                  <ResourceCard resource={resource} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {posts.length > 0 && (
          <section aria-labelledby="research-articles">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 id="research-articles" className="text-h2 text-ink">
                Latest from our research desk
              </h2>
              <Link href="/blog" className="text-small font-medium text-navy underline-offset-4 hover:underline">
                All articles →
              </Link>
            </div>
            <ul className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {posts.map((post) => (
                <li key={post.id} className="h-full">
                  <Link
                    href={`/blog/${post.slug}`}
                    className="group flex h-full flex-col overflow-hidden rounded-surface border border-line bg-surface transition-colors hover:border-navy"
                  >
                    {post.thumbnail && (
                      // eslint-disable-next-line @next/next/no-img-element -- blog thumbnails come from many hosts
                      <img src={post.thumbnail} alt="" className="aspect-[16/9] w-full object-cover" loading="lazy" />
                    )}
                    <div className="flex flex-1 flex-col p-5">
                      {post.category && <Eyebrow>{post.category}</Eyebrow>}
                      <h3 className="mt-2 text-h3 text-ink group-hover:text-navy">{post.title}</h3>
                      {post.excerpt && <p className="mt-2 line-clamp-3 text-small text-ink-muted">{post.excerpt}</p>}
                      <p className="mt-auto pt-4 text-caption text-ink-subtle">
                        {[post.author, post.publishedAt ? formatDate(post.publishedAt) : null].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
