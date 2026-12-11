import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EditorialManager } from "@/components/studio/site/EditorialManager";
import { EDITORIAL_RESOURCES } from "@/components/studio/site/editorialConfig";
import { apiFetch } from "@/lib/api/client";
import type { HomeNewsArticle } from "@/lib/api/homeForms";
import { requireStudioAccess } from "@/lib/auth/session";

export const metadata: Metadata = { title: "News" };
export const dynamic = "force-dynamic";

type PageProps = { searchParams: Promise<{ created?: string; create?: string }> };

/** Map a public feed article into the Studio list row shape (read-only live rows). */
function liveRow(article: HomeNewsArticle): Record<string, unknown> {
  return {
    id: article.id,
    title: article.title,
    source: article.source,
    url: article.url,
    image_url: article.image_url,
    is_hidden: false,
    summary: article.summary,
    published_at: article.published_at,
    origin: "rss",
  };
}

/**
 * Studio News: curated headlines you can edit, plus the live GTA feed that
 * already appears on the public site.
 */
export default async function NewsPage({ searchParams }: PageProps) {
  const session = await requireStudioAccess();
  if (!session?.user.isStaff) notFound();
  const params = await searchParams;
  const config = EDITORIAL_RESOURCES.news;

  const [{ getGtaRealEstateNews }, curatedBody] = await Promise.all([
    import("@/lib/api/gtaNews"),
    apiFetch<{ results: Array<Record<string, unknown>> }>("/api/home/studio/news/", {
      token: session.token,
    }).catch(() => ({ results: [] as Array<Record<string, unknown>> })),
  ]);

  const curated = Array.isArray(curatedBody.results) ? curatedBody.results : [];
  const curatedKeys = new Set(
    curated.flatMap((row) => {
      const title = typeof row.title === "string" ? row.title.trim().toLowerCase() : "";
      const url = typeof row.url === "string" ? row.url.split("&")[0].toLowerCase() : "";
      return [title, url].filter(Boolean);
    }),
  );

  const live = (await getGtaRealEstateNews(24).catch(() => [] as HomeNewsArticle[]))
    .filter((article) => {
      const title = article.title.toLowerCase();
      const url = article.url.split("&")[0].toLowerCase();
      return !curatedKeys.has(title) && !curatedKeys.has(url);
    })
    .map(liveRow);

  return (
    <EditorialManager
      resource={config.resource}
      title={config.title}
      lede={config.lede}
      rows={curated}
      liveRows={live}
      idKey={config.idKey}
      fields={config.fields}
      allowCreate
      openCreateOnMount={params.create === "1"}
      justCreated={params.created === "1"}
    />
  );
}
