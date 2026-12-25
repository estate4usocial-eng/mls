import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NewsFeedManager, type NewsSource, type NewsStory } from "@/components/studio/site/NewsFeedManager";
import { PageHeader } from "@/components/studio/ui/PageHeader";
import { apiFetch } from "@/lib/api/client";
import { requireStudioPermission } from "@/lib/auth/session";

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
    sourceId: typeof row.source_id === "number" ? row.source_id : null,
    sourceHidden: row.source_hidden === true,
  };
}

function toSource(row: RawStory): NewsSource | null {
  const id = typeof row.id === "number" ? row.id : null;
  if (id === null) return null;
  return {
    id,
    name: typeof row.name === "string" ? row.name : "",
    isHidden: row.is_hidden === true,
    isActive: row.is_active !== false,
    storyCount: typeof row.story_count === "number" ? row.story_count : 0,
    lastFetchedAt: typeof row.last_fetched_at === "string" ? row.last_fetched_at : "",
    lastError: typeof row.last_error === "string" ? row.last_error : "",
  };
}

/** Studio News: stories arrive from news feeds; staff show or hide stories, or whole sources. */
export default async function NewsPage() {
  const session = await requireStudioPermission("news.view");
  if (!session) notFound();

  const body = await apiFetch<{ results?: RawStory[]; sources?: RawStory[] }>("/api/home/studio/news/", {
    token: session.token,
  }).catch(() => ({ results: [] as RawStory[], sources: [] as RawStory[] }));
  const stories = (Array.isArray(body.results) ? body.results : [])
    .map(toStory)
    .filter((story): story is NewsStory => story !== null);
  const sources = (Array.isArray(body.sources) ? body.sources : [])
    .map(toSource)
    .filter((source): source is NewsSource => source !== null);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Editorial"
        title="News"
        description="Real estate and finance stories arrive automatically every hour from free news feeds, newest first. Only stories with a picture appear on the site. Hide any story you don't want shown, or hide a whole source."
      />
      <NewsFeedManager initial={stories} initialSources={sources} />
    </div>
  );
}
