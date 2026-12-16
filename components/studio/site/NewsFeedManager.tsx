"use client";

import { useState } from "react";
import { Eye, EyeOff, ExternalLink, ImageOff } from "lucide-react";
import { StudioButton } from "@/components/studio/StudioButton";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { Card } from "@/components/studio/ui/Card";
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

/**
 * News comes in automatically, every hour, from free real estate and finance
 * news feeds. The only decision left to the team is whether a story appears:
 * Show / Hide. Stories without a picture never appear on the site.
 */
export function NewsFeedManager({ initial }: { initial: NewsStory[] }) {
  const { toast } = useStudioFeedback();
  const [stories, setStories] = useState(initial);
  const [filter, setFilter] = useState<Filter>("all");
  const [busy, setBusy] = useState<number | null>(null);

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
    filter === "all" ? true : filter === "hidden" ? story.isHidden : !story.isHidden,
  );

  return (
    <div className="space-y-4">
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
                        story.isHidden ? "text-studio-muted" : "text-studio-ink",
                      )}
                    >
                      {story.title}
                      <ExternalLink className="ml-1 inline h-3.5 w-3.5 align-[-2px] text-studio-subtle" aria-hidden />
                    </a>
                    <p className="mt-0.5 text-caption text-studio-muted">
                      {story.source} · {when(story.publishedAt)}
                      {story.isHidden ? " · Hidden" : noPicture ? " · Not shown (no picture)" : ""}
                    </p>
                  </div>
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
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
