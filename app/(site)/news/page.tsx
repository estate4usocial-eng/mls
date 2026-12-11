import type { Metadata } from "next";
import { NewsIndex } from "@/components/news/NewsIndex";
import { Eyebrow } from "@/components/ui/Badge";
import { getNews } from "@/lib/api/homeForms";

export const metadata: Metadata = {
  title: "Daily real estate & financial news",
  description: "Latest GTA housing, mortgage rate, and investment headlines from HomeAtlas and live market feeds.",
  alternates: { canonical: "/news" },
};

export const revalidate = 300;

export default async function NewsPage() {
  const articles = (await getNews(40)) ?? [];

  return (
    <>
      <header className="border-b border-line bg-surface-alt py-8 sm:py-12">
        <div className="container-page">
          <Eyebrow>Stay informed</Eyebrow>
          <h1 className="mt-3 text-h1 text-ink">Daily Real Estate &amp; Financial News</h1>
          <p className="mt-2 max-w-2xl text-small text-ink-muted">
            Latest updates on GTA housing, mortgage rates, and investment trends. Headlines refresh automatically,
            with featured stories from the HomeAtlas team.
          </p>
        </div>
      </header>

      <div className="container-page py-8 sm:py-10">
        <NewsIndex articles={articles} />
      </div>
    </>
  );
}
