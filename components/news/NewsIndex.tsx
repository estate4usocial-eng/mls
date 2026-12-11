import { NewsCard } from "@/components/news/NewsCard";
import type { HomeNewsArticle } from "@/lib/api/homeForms";

export function NewsIndex({ articles }: { articles: HomeNewsArticle[] }) {
  if (articles.length === 0) {
    return (
      <div className="rounded-surface border border-line bg-surface px-6 py-14 text-center">
        <h2 className="text-h3 text-ink">No headlines right now</h2>
        <p className="mx-auto mt-2 max-w-md text-small text-ink-muted">
          Fresh GTA market stories will appear here as soon as the feed updates. Check back shortly.
        </p>
      </div>
    );
  }

  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {articles.map((article) => (
        <li key={article.id}>
          <NewsCard article={article} />
        </li>
      ))}
    </ul>
  );
}
