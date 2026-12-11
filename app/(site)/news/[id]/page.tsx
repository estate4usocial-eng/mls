import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NewsArticleView } from "@/components/news/NewsArticleView";
import { NewsCard } from "@/components/news/NewsCard";
import { getNews, getNewsArticle } from "@/lib/api/homeForms";
import { newsArticlePath } from "@/lib/api/gtaNews";
import { truncateText } from "@/lib/utils/markdown";

export const revalidate = 300;

type PageProps = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const article = await getNewsArticle(decodeURIComponent(id));
  if (!article) return { title: "Article not found" };
  const description = article.summary
    ? truncateText(article.summary.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(), 160)
    : undefined;
  return {
    title: article.title,
    description,
    alternates: { canonical: newsArticlePath(article.id) },
    openGraph: {
      title: article.title,
      description,
      type: "article",
      publishedTime: article.published_at ?? undefined,
      images: article.image_url ? [article.image_url] : undefined,
    },
  };
}

export default async function NewsArticlePage({ params }: PageProps) {
  const { id } = await params;
  const article = await getNewsArticle(decodeURIComponent(id));
  if (!article) notFound();

  const related = ((await getNews(8)) ?? []).filter((item) => item.id !== article.id).slice(0, 4);

  return (
    <div className="container-page py-8 sm:py-12">
      <NewsArticleView article={article} />

      {related.length > 0 ? (
        <section className="mt-14 border-t border-line pt-10">
          <h2 className="text-h3 text-ink">More headlines</h2>
          <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((item) => (
              <li key={item.id}>
                <NewsCard article={item} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
