import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NewsFeedManager, type NewsStory } from "@/components/studio/site/NewsFeedManager";
import { PageHeader } from "@/components/studio/ui/PageHeader";
import { apiFetch } from "@/lib/api/client";
import { requireStudioAccess } from "@/lib/auth/session";

export const metadata: Metadata = { title: "News" };
export const dynamic = "force-dynamic";

type RawStory = Record<string, unknown>;

function toStory(row: RawStory): NewsStory | null {
  const id = typeof row.id === "number" ? row.id : null;
  if (id === null) return null;
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  return {
    id,
    title: text(row.title),
    url: text(row.url),
    imageUrl: text(row.image_url),
    source: text(row.source),
    publishedAt: text(row.published_at),
    isHidden: row.is_hidden === true,
  };
}

/** Studio News: stories arrive from news feeds; staff only show or hide them. */
export default async function NewsPage() {
  const session = await requireStudioAccess();
  if (!session?.user.isStaff) notFound();

  const body = await apiFetch<{ results?: RawStory[] }>("/api/home/studio/news/", { token: session.token }).catch(
    () => ({ results: [] as RawStory[] }),
  );
  const stories = (Array.isArray(body.results) ? body.results : [])
    .map(toStory)
    .filter((story): story is NewsStory => story !== null);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Editorial"
        title="News"
        description="Real estate and finance stories arrive automatically every hour from free news feeds, newest first. Only stories with a picture appear on the site. Hide any story you don't want shown."
      />
      <NewsFeedManager initial={stories} />
    </div>
  );
}
