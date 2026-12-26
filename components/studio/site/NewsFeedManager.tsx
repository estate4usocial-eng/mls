"use client";

import { useState } from "react";
import { Eye, EyeOff, ExternalLink, ImageOff } from "lucide-react";
import { StudioButton } from "@/components/studio/StudioButton";
import { useModuleGates } from "@/components/studio/StudioAccessProvider";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { StatusBadge } from "@/components/studio/ui/Badge";
import { Card, CardHeader } from "@/components/studio/ui/Card";
import { fetchJson } from "@/lib/queries/fetcher";
import { cn } from "@/lib/utils/cn";

export interface NewsStory {
  id: number;
  title: string;
  url: string;
  imageUrl: string;
  source: string;
  publishedAt: string;
  isHidden: boolean;
  sourceId: number | null;
  /** The whole source is hidden, so the story is off the site whatever its own flag says. */
  sourceHidden: boolean;
}

export interface NewsSource {
  id: number;
  name: string;
  isHidden: boolean;
  /** Still fetched every hour (switched off in Django admin otherwise). */
  isActive: boolean;
  storyCount: number;
  lastFetchedAt: string;
  lastError: string;
}

type Filter = "all" | "shown" | "hidden";

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: "all", label: "All" },
  { id: "shown", label: "On the site" },
  { id: "hidden", label: "Hidden" },
];

function when(iso: string) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" });
}

/** Off the site: hidden itself, or hidden with its whole source. */
function offSite(story: NewsStory) {
  return story.isHidden || story.sourceHidden;
}

/**
 * News comes in automatically, every hour, from free real estate and finance
 * news feeds. The team decides what appears: Show / Hide one story, or hide a
 * whole source (every story from it, including ones that arrive later).
 * Stories without a picture never appear on the site.
 */
export function NewsFeedManager({
  initial,
  initialSources = [],
}: {
  initial: NewsStory[];
  initialSources?: NewsSource[];
}) {
  const { toast } = useStudioFeedback();
  // Hiding needs news.edit + news.unpublish, showing news.edit + news.publish.
  const gates = useModuleGates("news");
  const canToggle = (hidden: boolean) => gates.edit && (hidden ? gates.publish : gates.unpublish);
  const [stories, setStories] = useState(initial);
  const [sources, setSources] = useState(initialSources);
  const [filter, setFilter] = useState<Filter>("all");
  const [busy, setBusy] = useState<number | null>(null);
  const [busySource, setBusySource] = useState<number | null>(null);

  async function setSourceHidden(source: NewsSource, hidden: boolean) {
    setBusySource(source.id);
    try {
      await fetchJson<unknown>(`/api/studio/editorial/news-sources/${source.id}`, {
        method: "PATCH",
        body: { is_hidden: hidden },
        fallback: "Could not update that source.",
      });
      setSources((current) => current.map((item) => (item.id === source.id ? { ...item, isHidden: hidden } : item)));
      setStories((current) =>
        current.map((story) => (story.sourceId === source.id ? { ...story, sourceHidden: hidden } : story)),
      );
      toast(
        hidden
          ? `Every story from ${source.name} is now hidden from the site.`
          : `Stories from ${source.name} are showing again.`,
      );
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : "Could not update that source.", { error: true });
    } finally {
      setBusySource(null);
    }
  }

  async function setHidden(story: NewsStory, hidden: boolean) {
    setBusy(story.id);
    try {
      await fetchJson<unknown>(`/api/studio/editorial/news/${story.id}`, {
        method: "PATCH",
        body: { is_hidden: hidden },
        fallback: "Could not update that story.",
      });
      setStories((current) => current.map((item) => (item.id === story.id ? { ...item, isHidden: hidden } : item)));
      toast(hidden ? "Hidden from the site." : "Showing on the site.");
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : "Could not update that story.", { error: true });
    } finally {
      setBusy(null);
    }
  }

  const visible = stories.filter((story) =>
    filter === "all" ? true : filter === "hidden" ? offSite(story) : !offSite(story),
  );

  return (
    <div className="space-y-4">
      {sources.length > 0 ? (
        <Card>
          <CardHeader
            title="Sources"
            description="Hide a source to take every story from it off the site, including new ones as they arrive. It keeps being checked every hour, so showing it again brings its latest stories straight back."
          />
          <ul className="mt-4 divide-y divide-studio-line rounded-lg border border-studio-line">
            {sources.map((source) => (
              <li key={source.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-small font-semibold text-studio-ink">
                    {source.name}
                    {source.isHidden ? (
                      <StatusBadge tone="warning">Hidden from the site</StatusBadge>
                    ) : (
                      <StatusBadge tone="success">On the site</StatusBadge>
                    )}
                  </p>
                  <p className="mt-0.5 text-caption text-studio-muted">
                    {source.storyCount} {source.storyCount === 1 ? "story" : "stories"}
                    {source.lastFetchedAt ? ` · checked ${when(source.lastFetchedAt)}` : ""}
                    {!source.isActive ? " · not being checked" : source.lastError ? " · last check failed" : ""}
                  </p>
                </div>
                {canToggle(source.isHidden) ? (
                <StudioButton
                  variant={source.isHidden ? "secondary" : "ghost"}
                  size="sm"
                  disabled={busySource === source.id}
                  onClick={() => void setSourceHidden(source, !source.isHidden)}
                  aria-label={`${source.isHidden ? "Show" : "Hide"} every story from ${source.name}`}
                >
                  {source.isHidden ? <Eye className="h-4 w-4" aria-hidden /> : <EyeOff className="h-4 w-4" aria-hidden />}
                  {source.isHidden ? "Show source" : "Hide source"}
                </StudioButton>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <div className="inline-flex rounded-lg border border-studio-input bg-white p-0.5" role="tablist" aria-label="Filter stories">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={filter === item.id}
            onClick={() => setFilter(item.id)}
            className={cn(
              "h-8 rounded-md px-3 text-caption font-medium",
              filter === item.id ? "bg-studio-ink text-white" : "text-studio-muted hover:text-studio-ink",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <Card>
          <p className="text-small text-studio-muted">
            {stories.length === 0
              ? "No stories yet. New ones arrive automatically within the hour."
              : "No stories in this view."}
          </p>
        </Card>
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-studio-line">
            {visible.map((story) => {
              const noPicture = !story.imageUrl;
              return (
                <li key={story.id} className="flex items-center gap-4 px-4 py-3 sm:px-6">
                  <div className="h-14 w-20 shrink-0 overflow-hidden rounded-md bg-studio-soft">
                    {noPicture ? (
                      <span className="flex h-full w-full items-center justify-center text-studio-subtle">
                        <ImageOff className="h-5 w-5" aria-hidden />
                      </span>
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element -- remote feed images, any host
                      <img src={story.imageUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <a
                      href={story.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={cn(
                        "line-clamp-2 text-small font-semibold hover:underline",
                        offSite(story) ? "text-studio-muted" : "text-studio-ink",
                      )}
                    >
                      {story.title}
                      <ExternalLink className="ml-1 inline h-3.5 w-3.5 align-[-2px] text-studio-subtle" aria-hidden />
                    </a>
                    <p className="mt-0.5 text-caption text-studio-muted">
                      {story.source} · {when(story.publishedAt)}
                      {story.sourceHidden
                        ? " · Hidden with its source"
                        : story.isHidden
                          ? " · Hidden"
                          : noPicture
                            ? " · Not shown (no picture)"
                            : ""}
                    </p>
                  </div>
                  {story.sourceHidden ? (
                    // The source decides while it is hidden; "Show source" above brings it back.
                    <span className="shrink-0 text-caption text-studio-subtle">Source hidden</span>
                  ) : !canToggle(story.isHidden) ? null : (
                    <StudioButton
                      variant={story.isHidden ? "secondary" : "ghost"}
                      size="sm"
                      disabled={busy === story.id}
                      onClick={() => void setHidden(story, !story.isHidden)}
                      aria-label={`${story.isHidden ? "Show" : "Hide"} “${story.title}”`}
                    >
                      {story.isHidden ? <Eye className="h-4 w-4" aria-hidden /> : <EyeOff className="h-4 w-4" aria-hidden />}
                      {story.isHidden ? "Show" : "Hide"}
                    </StudioButton>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
