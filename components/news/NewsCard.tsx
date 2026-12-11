import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { newsArticlePath } from "@/lib/api/gtaNews";
import type { HomeNewsArticle } from "@/lib/api/homeForms";
import { NewsGlyph } from "@/components/home/sections/contentIcons";

const CARD =
  "group flex h-full flex-col overflow-hidden rounded-control border border-line transition-shadow hover:shadow-card-hover";

export function relativeNewsTime(value: string | null): string | null {
  if (!value) return null;
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return null;
  const minutes = Math.max(0, Math.round((Date.now() - then) / 60_000));
  if (minutes < 60) return minutes <= 1 ? "Just now" : `${minutes} minutes ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return new Date(value).toLocaleDateString("en-CA", { month: "short", day: "numeric" });
}

export function NewsCard({ article }: { article: HomeNewsArticle }) {
  const when = relativeNewsTime(article.published_at);
  return (
    <Link href={newsArticlePath(article.id)} className={CARD}>
      <div className="relative flex h-35 items-center justify-center overflow-hidden bg-surface-alt">
        {article.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- publisher / Studio images come from arbitrary hosts
          <img
            src={article.image_url}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <NewsGlyph className="h-10 w-10 text-ink-subtle" />
        )}
        {article.tag ? (
          <Badge tone="navy" className="absolute left-3 top-3">
            {article.tag}
          </Badge>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="line-clamp-3 text-small font-semibold text-ink">{article.title}</h3>
        <div className="mt-auto flex items-center justify-between gap-2 pt-3">
          <span className="truncate text-caption text-ink-subtle">
            {[article.source, when].filter(Boolean).join(" · ")}
          </span>
          <span className="shrink-0 text-caption font-medium text-gold group-hover:underline">Read →</span>
        </div>
      </div>
    </Link>
  );
}
