"use client";

import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Eye, EyeOff } from "lucide-react";
import { StudioSegment, segmentItem } from "@/components/studio/chrome";
import { Banner, Card, CardHeader, NumberBadge, StatusBadge } from "@/components/studio/ui";
import { CommunityOrderPanel } from "@/components/studio/site/CommunityOrderPanel";
import { DocumentEditor } from "@/components/studio/site/DocumentEditor";
import { TreeForm } from "@/components/studio/site/TreeForm";
import { StudioLinkButton } from "@/components/studio/StudioButton";
import { Switch } from "@/components/ui/Switch";
import { SECTION_META, type HomepageDocument, type SectionId } from "@/lib/site/types";
import { validateHomepage } from "@/lib/site/validate";
import { cn } from "@/lib/utils/cn";

export function HomepageEditor() {
  return (
    <DocumentEditor
      siteKey="homepage"
      title="Homepage"
      lede="Pick a section on the left, edit it, then check the preview. The layout of each section stays the same. The hero always stays on the page."
      validate={(draft) => validateHomepage(draft as HomepageDocument)}
      skeleton="homepage"
      previewOf={(draft, extra) => ({ kind: "homepage", document: draft, sectionId: extra.sectionId, fullPage: extra.fullPage === true })}
    >
      {(draft, update, errors, setPreviewExtra, openPreview) => (
        <HomepageForm
          draft={draft as HomepageDocument}
          update={update as (next: HomepageDocument) => void}
          errors={errors}
          setPreviewExtra={setPreviewExtra}
          openPreview={openPreview}
        />
      )}
    </DocumentEditor>
  );
}

function HomepageForm({
  draft,
  update,
  errors,
  setPreviewExtra,
  openPreview,
}: {
  draft: HomepageDocument;
  update: (next: HomepageDocument) => void;
  errors: Record<string, string>;
  setPreviewExtra: (extra: Record<string, unknown>) => void;
  openPreview: () => void;
}) {
  const [active, setActive] = useState<SectionId>(draft.sections[0]?.id ?? "hero");
  const [fullPage, setFullPage] = useState(false);
  const index = draft.sections.findIndex((section) => section.id === active);
  const section = draft.sections[index] ?? draft.sections[0];
  useEffect(() => {
    setPreviewExtra({ sectionId: section?.id, fullPage });
  }, [section?.id, fullPage, setPreviewExtra]);
  if (!section) return null;
  const meta = SECTION_META[section.id];

  function setSection(next: HomepageDocument["sections"][number]) {
    update({ sections: draft.sections.map((item) => (item.id === next.id ? next : item)) });
  }

  function showPreview(wholePage: boolean) {
    setFullPage(wholePage);
    setPreviewExtra({ sectionId: section.id, fullPage: wholePage });
    openPreview();
  }

  function move(from: number, direction: -1 | 1) {
    const to = from + direction;
    if (to < 0 || to >= draft.sections.length) return;
    const sections = draft.sections.slice();
    [sections[from], sections[to]] = [sections[to], sections[from]];
    update({ sections });
  }

  const shownCount = draft.sections.filter((item) => item.id === "hero" || item.visible).length;
  const sectionVisible = section.id === "hero" ? true : section.visible;

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-6">
      <nav
        aria-label="Homepage sections"
        className="overflow-hidden rounded-studio-card border border-studio-line bg-white shadow-studio lg:sticky lg:top-[calc(var(--studio-header-h,0px)+18px)] lg:flex lg:max-h-[calc(100dvh-var(--studio-header-h,0px)-7rem)] lg:flex-col"
      >
        <div className="flex items-center justify-between gap-2 border-b border-studio-line px-4 py-3">
          <p className="text-caption font-semibold uppercase tracking-[0.1em] text-studio-muted">Sections</p>
          <span className="text-caption tabular-nums text-studio-muted">
            {shownCount}/{draft.sections.length} shown
          </span>
        </div>
        <ol className="max-h-[22rem] overflow-y-auto p-1.5 sm:grid sm:grid-cols-2 sm:gap-x-1.5 lg:block lg:max-h-none lg:flex-1">
          {draft.sections.map((item, itemIndex) => {
            const info = SECTION_META[item.id];
            const selected = item.id === section.id;
            const hidden = !item.visible && item.id !== "hero";
            return (
              <li
                key={item.id}
                className={cn(
                  "group flex items-center gap-1 rounded-lg transition-colors",
                  selected ? "bg-studio-accent-soft" : "hover:bg-studio-hover",
                )}
              >
                <button
                  type="button"
                  onClick={() => setActive(item.id)}
                  aria-current={selected ? "true" : undefined}
                  className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 py-2 text-left"
                >
                  <NumberBadge value={itemIndex + 1} active={selected} />
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate text-small", selected ? "font-bold" : "font-medium", hidden ? "text-studio-muted" : "text-studio-ink")}>
                      {info.label}
                    </span>
                    <span className={cn("flex items-center gap-1 text-[0.6875rem]", hidden ? "text-studio-warning" : "text-studio-subtle")}>
                      {hidden ? <EyeOff className="h-3 w-3" aria-hidden /> : <Eye className="h-3 w-3" aria-hidden />}
                      {hidden ? "Hidden" : "Shown"}
                    </span>
                  </span>
                </button>
                <div className="flex shrink-0 flex-col pr-1">
                  <button
                    type="button"
                    className="grid h-6 w-6 place-items-center rounded-md text-studio-muted hover:bg-white hover:text-studio-ink disabled:pointer-events-none disabled:opacity-30"
                    aria-label={`Move ${info.label} up`}
                    title="Move up"
                    disabled={itemIndex === 0}
                    onClick={() => move(itemIndex, -1)}
                  >
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden />
                  </button>
                  <button
                    type="button"
                    className="grid h-6 w-6 place-items-center rounded-md text-studio-muted hover:bg-white hover:text-studio-ink disabled:pointer-events-none disabled:opacity-30"
                    aria-label={`Move ${info.label} down`}
                    title="Move down"
                    disabled={itemIndex === draft.sections.length - 1}
                    onClick={() => move(itemIndex, 1)}
                  >
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="min-w-0 space-y-[17px]">
        <Card>
          <CardHeader
            number={index + 1}
            title={meta.label}
            description={meta.summary}
            actions={sectionVisible ? <StatusBadge tone="success">Shown</StatusBadge> : <StatusBadge tone="warning">Hidden</StatusBadge>}
          />
          <div className="mt-5 grid gap-3 md:grid-cols-2">
            <label
              className={cn(
                "flex items-center justify-between gap-3 rounded-[10px] border border-studio-line bg-studio-soft px-3.5 py-3",
                meta.canHide ? "cursor-pointer" : "cursor-not-allowed",
              )}
            >
              <span className="min-w-0">
                <span className="block text-small font-semibold text-studio-ink">Show on the homepage</span>
                <span className="block text-caption text-studio-muted">
                  {meta.canHide ? "Turn off to hide it after you publish." : "This section can't be hidden."}
                </span>
              </span>
              <Switch
                aria-label={`Show ${meta.label} on the homepage`}
                checked={sectionVisible}
                disabled={!meta.canHide}
                onCheckedChange={(visible) => setSection({ ...section, visible })}
              />
            </label>
            <div className="flex flex-col justify-center gap-2 rounded-[10px] border border-studio-line bg-studio-soft px-3.5 py-3">
              <span className="text-small font-semibold text-studio-ink">Preview</span>
              <StudioSegment label="Preview scope">
                <button type="button" className={segmentItem(!fullPage)} aria-pressed={!fullPage} onClick={() => showPreview(false)}>
                  This section
                </button>
                <button type="button" className={segmentItem(fullPage)} aria-pressed={fullPage} onClick={() => showPreview(true)}>
                  Whole page
                </button>
              </StudioSegment>
            </div>
          </div>
          {!meta.canHide || (!section.visible && section.id !== "hero") ? (
            <div className="mt-3 space-y-2">
              {!meta.canHide && (
                <Banner tone="info">The hero stays on the page. You can still change its photo and words.</Banner>
              )}
              {!section.visible && section.id !== "hero" && (
                <Banner tone="warning">This section is hidden. Visitors will not see it after you publish.</Banner>
              )}
            </div>
          ) : null}
        </Card>

        {section.id === "keywords" ? (
          <Banner
            tone="info"
            title="Edit the search chips and filters"
            action={
              <StudioLinkButton href="/studio/keywords" variant="primary" size="sm">
                Open editor
              </StudioLinkButton>
            }
          >
            Labels, URL slugs, MLS filters, description keywords, and pinned MLS® numbers are managed on a dedicated page
            under Listings — not in these heading fields.
          </Banner>
        ) : null}

        {section.id === "trendingCommunities" ? (
          <CommunityOrderPanel
            content={section.content}
            error={Object.entries(errors).find(([key]) => key.startsWith(`sections.${section.id}.cityOrder`))?.[1]}
            onChange={(cityOrder) =>
              setSection({ ...section, content: { ...section.content, cityOrder: cityOrder.length ? cityOrder : undefined } })
            }
          />
        ) : null}

        <Card>
          <CardHeader title="Content" headingLevel={3} description="Words, links, and images for this section. Changes show in the preview." />
          <div className="mt-5">
            <TreeForm
              value={withoutOwnPanels(section.content)}
              path={`sections.${section.id}`}
              errors={errors}
              onChange={(content) =>
                setSection({ ...section, content: { ...(content as Record<string, unknown>), ...ownPanelValues(section.content) } })
              }
            />
          </div>
        </Card>
      </div>
    </div>
  );
}

/**
 * Keys kept out of the generic form: edited by a panel above it, or (the
 * hero's home types) only a backup for when the database's types cannot load.
 */
const OWN_PANEL_KEYS = ["cityOrder", "propertyTypes"];

function withoutOwnPanels(content: Record<string, unknown>) {
  const rest = { ...content };
  for (const key of OWN_PANEL_KEYS) delete rest[key];
  return rest;
}

function ownPanelValues(content: Record<string, unknown>) {
  const kept: Record<string, unknown> = {};
  for (const key of OWN_PANEL_KEYS) if (content[key] !== undefined) kept[key] = content[key];
  return kept;
}
