"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarClock,
  Clock,
  ExternalLink,
  Eye,
  FileText,
  HelpCircle,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Search,
  Settings2,
  Trash2,
  Wand2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArticleBody } from "@/components/studio/ArticleBody";
import { RichTextEditor } from "@/components/studio/RichTextEditor";
import { useStudioAccess, ViewOnlyBanner } from "@/components/studio/StudioAccessProvider";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { StudioSelect } from "@/components/studio/StudioSelect";
import { StudioButton, StudioLinkButton } from "@/components/studio/StudioButton";
import { studioStickyTop } from "@/components/studio/chrome";
import { Banner } from "@/components/studio/ui/Banner";
import { StatusBadge } from "@/components/studio/ui/Badge";
import {
  AutoTextarea,
  CheckList,
  CoverImage,
  FieldRow,
  LengthMeter,
  Panel,
  TagInput,
  inputClass,
  parseTags,
  textareaClass,
  type CheckItem,
} from "@/components/studio/posts/PostEditorParts";
import { ConfirmDialog, PromptDialog } from "@/components/ui/Dialogs";
import type { FaqItem, StudioPost, StudioPostInput } from "@/lib/api/studio";
import type { BlogCategory } from "@/lib/api/blog";
import { useCreateCategory, useSavePost, useUploadStudioImage } from "@/lib/queries/studio";
import { slugify } from "@/lib/seo/urls";
import { postEditorControls } from "@/lib/studio/actionGates";
import { cn } from "@/lib/utils/cn";
import { toArticleHtml, toPlainText } from "@/lib/utils/markdown";

/** Everything the form holds. Kept flat so change tracking stays simple. */
interface FormState {
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  categoryId: string;
  tags: string;
  embedUrl: string;
  status: "draft" | "published";
  publishDate: string;
  seoTitle: string;
  seoDescription: string;
  focusKeyword: string;
  seoCanonicalUrl: string;
  seoNoindex: boolean;
  faqItems: FaqItem[];
  /** Featured / social share image URL (from the CMS or a fresh Studio upload). */
  thumbnailUrl: string | null;
}

function toFormState(post: StudioPost | null): FormState {
  return {
    title: post?.title ?? "",
    slug: post?.slug ?? "",
    excerpt: post?.excerpt ?? "",
    // The editor works in HTML; a post stored as Markdown is converted on load
    // (and saved back as HTML the next time the author saves).
    content: toArticleHtml(post?.content),
    categoryId: post?.categoryId ? String(post.categoryId) : "",
    tags: post?.tags.join(", ") ?? "",
    embedUrl: post?.embedUrl ?? "",
    status: post?.status ?? "draft",
    // <input type="datetime-local"> wants `YYYY-MM-DDTHH:mm` in LOCAL time.
    publishDate: post?.publishDate ? toLocalInput(post.publishDate) : "",
    seoTitle: post?.seoTitle ?? "",
    seoDescription: post?.seoDescription ?? "",
    focusKeyword: post?.focusKeyword ?? "",
    seoCanonicalUrl: post?.seoCanonicalUrl ?? "",
    seoNoindex: post?.seoNoindex ?? false,
    faqItems: post?.faqItems ?? [],
    thumbnailUrl: post?.thumbnailUrl ?? null,
  };
}

function toLocalInput(iso: string | Date): string {
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Local datetime-local value back to an ISO instant the API can store. */
function toIso(local: string): string | null {
  if (!local) return null;
  const date = new Date(local);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function buildPayload(form: FormState, thumbnailDirty: boolean): StudioPostInput {
  const payload: StudioPostInput = {
    title: form.title.trim(),
    slug: form.slug.trim() || undefined,
    excerpt: form.excerpt.trim(),
    content: form.content,
    category_id: form.categoryId ? Number(form.categoryId) : null,
    tags: form.tags.trim(),
    embed_url: form.embedUrl.trim(),
    status: form.status,
    publish_date: toIso(form.publishDate),
    seo_title: form.seoTitle.trim(),
    seo_description: form.seoDescription.trim(),
    focus_keyword: form.focusKeyword.trim(),
    seo_canonical_url: form.seoCanonicalUrl.trim(),
    seo_noindex: form.seoNoindex,
    faq_items: form.faqItems.filter((item) => item.question.trim() || item.answer.trim()),
  };
  // Only send when the author changed it — otherwise a no-op PATCH would
  // re-download and re-save the same Cloudinary object on every autosave.
  if (thumbnailDirty) {
    payload.thumbnail_url = form.thumbnailUrl ?? "";
  }
  return payload;
}

/* Settings panel visibility, remembered per browser. */
const SIDEBAR_KEY = "studio-post-settings";
const sidebarListeners = new Set<() => void>();
function subscribeSidebar(cb: () => void) {
  sidebarListeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    sidebarListeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}
const readSidebar = () => localStorage.getItem(SIDEBAR_KEY) !== "hidden";
function writeSidebar(show: boolean) {
  localStorage.setItem(SIDEBAR_KEY, show ? "shown" : "hidden");
  sidebarListeners.forEach((cb) => cb());
}

type SettingsTab = "post" | "seo" | "faq";

const WORDS_PER_MINUTE = 230;

function videoProvider(url: string): string | null {
  if (!url.trim()) return null;
  if (/(youtube\.com|youtu\.be)\//i.test(url)) return "YouTube";
  if (/vimeo\.com\//i.test(url)) return "Vimeo";
  return "unknown";
}

interface PostEditorProps {
  post: StudioPost | null;
  categories: BlogCategory[];
}

export function PostEditor({ post, categories }: PostEditorProps) {
  const feedback = useStudioFeedback();
  const router = useRouter();
  const isNew = post === null;

  const [form, setForm] = useState<FormState>(() => toFormState(post));
  // Save / Publish / Unpublish show only with their codes; without blog.edit
  // (blog.add for a new post) the editor is view-only.
  const controls = postEditorControls(useStudioAccess(), { isNew, published: form.status === "published" });
  const readOnly = controls.readOnly;
  const [categoryList, setCategoryList] = useState(categories);
  const [slug, setSlug] = useState(post?.slug ?? "");
  const [updatedAt, setUpdatedAt] = useState(post?.updatedAt ?? null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  // Featured image only goes on the wire when the author picks or clears one.
  const [thumbnailDirty, setThumbnailDirty] = useState(false);
  // mutateAsync is stable, so it can sit in `persist`'s deps without churning
  // the autosave effect below.
  const { mutateAsync: savePost, isPending: saving } = useSavePost();
  const { mutateAsync: uploadImage, isPending: uploadingFeatured } = useUploadStudioImage();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const showSidebar = useSyncExternalStore(subscribeSidebar, readSidebar, () => true);
  const [tab, setTab] = useState<SettingsTab>("post");
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);
  const [addingCategory, setAddingCategory] = useState(false);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const { mutateAsync: createCategory, isPending: creatingCategory } = useCreateCategory();
  // Sampled once when the editor mounts. A lazy initializer runs outside the
  // render pass, so this is pure per React's rules while still giving the UI a
  // fixed "now" to compare dates against for this editing session.
  const [renderedAt] = useState(() => Date.now());

  const root = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);

  const set = useCallback(<K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
  }, []);

  /** The one place that talks to the API, so every caller shares its rules. */
  const persist = useCallback(
    async (
      overrides: Partial<StudioPostInput> = {},
      { silent = false }: { silent?: boolean } = {},
    ): Promise<StudioPost | null> => {
      if (readOnly) return null;
      const payload = { ...buildPayload(form, thumbnailDirty), ...overrides };
      if (!payload.title) {
        setError("Give the post a title before saving.");
        document.getElementById("post-title")?.focus();
        return null;
      }

      if (!silent) setError(null);

      try {
        const saved = await savePost({
          slug,
          // Only send the concurrency guard on updates, and only when we know
          // what we last saw.
          payload: slug && updatedAt ? { ...payload, expected_updated_at: updatedAt } : payload,
        });
        setSlug(saved.slug);
        setUpdatedAt(saved.updatedAt);
        setSavedAt(new Date());
        setDirty(false);
        setThumbnailDirty(false);
        setForm((prev) => ({ ...prev, thumbnailUrl: saved.thumbnailUrl }));

        // A new post gets a server-assigned slug; move to its real URL so a
        // refresh (or a second save) edits rather than creating a duplicate.
        if (isNew) {
          router.replace(`/studio/posts/${encodeURIComponent(saved.slug)}`);
          router.refresh();
        }
        return saved;
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Could not save the post.");
        return null;
      }
    },
    [form, isNew, readOnly, router, slug, thumbnailDirty, updatedAt, savePost],
  );

  async function handleFeaturedImage(file: File) {
    setError(null);
    try {
      const data = await uploadImage(file);
      setForm((prev) => ({ ...prev, thumbnailUrl: data.url }));
      setThumbnailDirty(true);
      setDirty(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not upload that featured image.");
    }
  }

  function clearFeaturedImage() {
    setForm((prev) => ({ ...prev, thumbnailUrl: null }));
    setThumbnailDirty(true);
    setDirty(true);
  }

  // Autosave — DRAFTS ONLY. Silently rewriting a live post as someone types is
  // how a half-edited article reaches readers, so a published post always takes
  // an explicit Save.
  const persistRef = useRef(persist);
  const savingRef = useRef(saving);
  // Writing a ref during render is not safe under concurrent rendering; keep the
  // latest `persist` in an effect so the autosave timer never calls a stale one.
  useEffect(() => {
    persistRef.current = persist;
    savingRef.current = saving;
  }, [persist, saving]);
  useEffect(() => {
    if (!dirty || form.status !== "draft" || !slug || !form.title.trim()) return;
    const timer = setTimeout(() => {
      void persistRef.current({}, { silent: true });
    }, 2500);
    return () => clearTimeout(timer);
  }, [dirty, form.status, form.title, slug]);

  // Warn before losing unsaved text to a tab close or a back button.
  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  // Keyboard: Ctrl/⌘+S saves, Ctrl/⌘+\ toggles the settings panel.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      if (event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (!savingRef.current) void persistRef.current();
      } else if (event.key === "\\") {
        event.preventDefault();
        writeSidebar(!readSidebar());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Publish the action bar's height so the formatting toolbar and the settings
  // column stick right below it.
  useEffect(() => {
    const el = bar.current;
    const host = root.current;
    if (!el || !host) return;
    const sync = () => host.style.setProperty("--studio-header-h", `${el.offsetHeight}px`);
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  async function addCategory(name: string) {
    setCategoryError(null);
    try {
      const category = await createCategory(name);
      setCategoryList((prev) => [...prev, category]);
      set("categoryId", String(category.id));
      setAddingCategory(false);
    } catch (caught) {
      setCategoryError(caught instanceof Error ? caught.message : "Could not create that category.");
    }
  }

  const scheduledFor = form.publishDate ? new Date(form.publishDate) : null;
  // Scheduling depends on the clock, and render must stay pure — so "now" is the
  // mount time sampled above; handlers read the live clock.
  const publishAt = form.publishDate ? new Date(form.publishDate).getTime() : null;
  const isFuture = publishAt !== null && Number.isFinite(publishAt) && publishAt > renderedAt;
  const isLive = form.status === "published" && !isFuture;
  const isScheduled = form.status === "published" && isFuture;

  async function handlePublish() {
    // Stays open (spinning) while saving, so a failure is seen, not lost.
    const saved = await persist({ status: "published" });
    setConfirmPublish(false);
    if (saved) {
      setForm((prev) => ({ ...prev, status: "published" }));
      const message = isFuture
        ? `Scheduled. It will appear on the blog at ${scheduledFor?.toLocaleString("en-CA")}.`
        : "Published. It's live on the blog now.";
      setNotice(message);
      feedback.toast(message);
    }
  }

  async function handleUnpublish() {
    const saved = await persist({ status: "draft" });
    if (saved) {
      setForm((prev) => ({ ...prev, status: "draft" }));
      const message = "Moved back to draft. It's no longer visible on the blog.";
      setNotice(message);
      feedback.toast(message);
    }
  }

  /* ---------------------------- Derived content --------------------------- */

  const plainBody = useMemo(() => toPlainText(form.content), [form.content]);
  const words = plainBody ? plainBody.split(/\s+/).length : 0;
  const readMinutes = Math.max(1, Math.round(words / WORDS_PER_MINUTE));
  const effectiveSlug = form.slug.trim() || slug;
  const seoTitle = form.seoTitle || form.title;
  const seoDescription = form.seoDescription || toPlainText(form.excerpt);
  const video = videoProvider(form.embedUrl);

  function openTab(next: SettingsTab, focusId?: string) {
    if (!showSidebar) writeSidebar(true);
    setTab(next);
    if (focusId) window.requestAnimationFrame(() => document.getElementById(focusId)?.focus());
  }

  function focusField(id: string) {
    // focus() scrolls #main to the field; scrollIntoView would also move the
    // console's clipped ancestors.
    document.getElementById(id)?.focus();
  }

  const keyword = form.focusKeyword.trim().toLowerCase();
  const seoChecks: CheckItem[] = [
    {
      id: "title-length",
      label: "SEO title is 30–60 characters",
      ok: seoTitle.length >= 30 && seoTitle.length <= 60,
      hint: `Currently ${seoTitle.length}.`,
      onFix: () => openTab("seo", "post-seo-title"),
    },
    {
      id: "desc-length",
      label: "Meta description is 120–155 characters",
      ok: seoDescription.length >= 120 && seoDescription.length <= 155,
      hint: `Currently ${seoDescription.length}${form.seoDescription ? "" : " (from the excerpt)"}.`,
      onFix: () => openTab("seo", "post-seo-description"),
    },
    ...(keyword
      ? [
          {
            id: "kw-title",
            label: "Focus keyword in the title",
            ok: seoTitle.toLowerCase().includes(keyword),
            onFix: () => openTab("seo", "post-seo-title"),
          },
          {
            id: "kw-desc",
            label: "Focus keyword in the description",
            ok: seoDescription.toLowerCase().includes(keyword),
            onFix: () => openTab("seo", "post-seo-description"),
          },
          {
            id: "kw-slug",
            label: "Focus keyword in the URL",
            ok: Boolean(effectiveSlug) && effectiveSlug.includes(slugify(keyword)),
            onFix: () => openTab("post", "post-slug"),
          },
          {
            id: "kw-intro",
            label: "Focus keyword in the first paragraph",
            ok: plainBody.split(/\s+/).slice(0, 100).join(" ").toLowerCase().includes(keyword),
          },
        ]
      : [
          {
            id: "kw",
            label: "Set a focus keyword",
            ok: false,
            hint: "The phrase you want this post to rank for.",
            onFix: () => openTab("seo", "post-focus-keyword"),
          },
        ]),
    { id: "length", label: "At least 300 words", ok: words >= 300, hint: `${words} so far.` },
    { id: "cover", label: "Has a cover image", ok: Boolean(form.thumbnailUrl), onFix: () => focusField("post-cover") },
  ];
  const seoScore = Math.round((seoChecks.filter((c) => c.ok).length / seoChecks.length) * 100);
  const seoTone = seoScore >= 80 ? "success" : seoScore >= 50 ? "warning" : "danger";

  const readiness: CheckItem[] = [
    { id: "title", label: "Title", ok: Boolean(form.title.trim()), onFix: () => focusField("post-title") },
    { id: "body", label: "Body", ok: words >= 50, hint: words ? `${words} words — keep going.` : "Start writing.", onFix: () => focusField("post-body-anchor") },
    { id: "excerpt", label: "Excerpt", ok: Boolean(form.excerpt.trim()), hint: "Shown on blog cards and in search.", onFix: () => focusField("post-excerpt") },
    { id: "cover", label: "Cover image", ok: Boolean(form.thumbnailUrl), hint: "Used on cards and social shares.", onFix: () => focusField("post-cover") },
    { id: "category", label: "Category", ok: Boolean(form.categoryId), onFix: () => openTab("post", "post-category") },
  ];
  const readyCount = readiness.filter((c) => c.ok).length;

  /* ---------------------------------- UI ---------------------------------- */

  const statusBadge = isLive ? (
    <StatusBadge tone="success">Live</StatusBadge>
  ) : isScheduled ? (
    <StatusBadge tone="info">Scheduled</StatusBadge>
  ) : (
    <StatusBadge tone="neutral">Draft</StatusBadge>
  );

  const saveState = saving
    ? { text: "Saving…", tone: "text-studio-muted", dot: "bg-studio-accent animate-pulse" }
    : dirty
      ? {
          text: form.status === "published" ? "Unsaved — live post unchanged" : slug ? "Unsaved — autosaving" : "Not saved yet",
          tone: "text-studio-warning",
          dot: "bg-studio-warning",
        }
      : savedAt
        ? {
            text: `Saved ${savedAt.toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit" })}`,
            tone: "text-studio-muted",
            dot: "bg-studio-success",
          }
        : slug
          ? { text: "All changes saved", tone: "text-studio-muted", dot: "bg-studio-success" }
          : { text: "New post", tone: "text-studio-muted", dot: "bg-studio-subtle" };

  return (
    <div ref={root} className="min-w-0">
      {/* ------------------------------------------------------------------ */}
      {/* Action bar                                                          */}
      {/* ------------------------------------------------------------------ */}
      <div
        ref={bar}
        data-studio-sticky-header
        className={cn(studioStickyTop, "studio-no-print mb-4 flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 py-2.5")}
      >
        <Link
          href="/studio/posts"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-caption font-semibold text-studio-muted hover:bg-studio-hover hover:text-studio-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
          Posts
        </Link>
        <span className="hidden h-5 w-px bg-studio-line sm:block" aria-hidden />
        {statusBadge}
        <span className={cn("inline-flex items-center gap-1.5 text-caption", saveState.tone)} aria-live="polite">
          <span className={cn("h-1.5 w-1.5 rounded-full", saveState.dot)} aria-hidden />
          {saveState.text}
        </span>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <span className="hidden items-center gap-1.5 text-caption tabular-nums text-studio-muted xl:inline-flex">
            <FileText className="h-3.5 w-3.5" aria-hidden />
            {words.toLocaleString("en-CA")} words · {readMinutes} min read
          </span>
          <button
            type="button"
            onClick={() => writeSidebar(!showSidebar)}
            aria-pressed={showSidebar}
            aria-controls="post-settings"
            title={`${showSidebar ? "Hide" : "Show"} settings (Ctrl+\\)`}
            className="hidden h-8 w-8 place-items-center rounded-lg border border-studio-line bg-white text-studio-ink-soft hover:bg-studio-hover hover:text-studio-ink lg:grid"
          >
            {showSidebar ? <PanelRightClose className="h-4 w-4" aria-hidden /> : <PanelRightOpen className="h-4 w-4" aria-hidden />}
            <span className="sr-only">{showSidebar ? "Hide settings" : "Show settings"}</span>
          </button>
          {slug ? (
            <StudioLinkButton href={`/studio/posts/${encodeURIComponent(slug)}/preview`} variant="secondary">
              <Eye className="h-3.5 w-3.5" aria-hidden />
              <span className="hidden sm:inline">Preview</span>
            </StudioLinkButton>
          ) : null}
          {isLive && slug ? (
            <StudioLinkButton href={`/blog/${encodeURIComponent(slug)}`} variant="ghost" target="_blank" rel="noreferrer">
              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              <span className="hidden sm:inline">View live</span>
            </StudioLinkButton>
          ) : null}
          {controls.save ? (
            <StudioButton variant="secondary" onClick={() => void persist()} loading={saving} title="Save (Ctrl+S)">
              {form.status === "published" ? "Save changes" : "Save draft"}
            </StudioButton>
          ) : null}
          {controls.unpublish ? (
            <StudioButton variant="danger-outline" onClick={() => setConfirmUnpublish(true)} disabled={saving}>
              Unpublish
            </StudioButton>
          ) : null}
          {controls.publish ? (
            <StudioButton onClick={() => setConfirmPublish(true)} disabled={saving}>
              {isFuture ? <CalendarClock className="h-3.5 w-3.5" aria-hidden /> : null}
              {isFuture ? "Schedule" : "Publish"}
            </StudioButton>
          ) : null}
        </div>
      </div>

      {readOnly ? (
        <div className="mb-4">
          <ViewOnlyBanner>You can read this post, but your role can&apos;t change it.</ViewOnlyBanner>
        </div>
      ) : null}
      {error || notice ? (
        <div className="mb-4 space-y-2">
          {error ? (
            <Banner
              tone="critical"
              action={
                <button type="button" onClick={() => setError(null)} className="text-caption font-semibold text-studio-muted hover:text-studio-ink">
                  Dismiss
                </button>
              }
            >
              {error}
            </Banner>
          ) : null}
          {notice ? (
            <Banner
              tone="success"
              action={
                <span className="flex items-center gap-3">
                  {isLive && slug ? (
                    <Link href={`/blog/${encodeURIComponent(slug)}`} className="text-caption font-semibold text-studio-ink underline">
                      View it
                    </Link>
                  ) : null}
                  <button type="button" onClick={() => setNotice(null)} className="text-caption font-semibold text-studio-muted hover:text-studio-ink">
                    Dismiss
                  </button>
                </span>
              }
            >
              {notice}
            </Banner>
          ) : null}
        </div>
      ) : null}

      <div
        className={cn(
          "grid grid-cols-1 items-start gap-5",
          showSidebar && "lg:grid-cols-[minmax(0,1fr)_340px] 2xl:grid-cols-[minmax(0,1fr)_380px]",
        )}
      >
        {/* ---------------------------------------------------------------- */}
        {/* Writing canvas                                                    */}
        {/* ---------------------------------------------------------------- */}
        <article className="min-w-0 rounded-studio-card border border-studio-line bg-white shadow-studio">
          <fieldset disabled={readOnly} className="min-w-0">
          <CoverImage
            readOnly={readOnly}
            url={form.thumbnailUrl}
            alt={form.title.trim() || "Cover image preview"}
            uploading={uploadingFeatured}
            onFile={(file) => void handleFeaturedImage(file)}
            onRemove={clearFeaturedImage}
            onReject={setError}
          />

          <div className="space-y-2 px-5 pb-4 pt-6 sm:px-8 sm:pt-8">
            {form.categoryId ? (
              <button
                type="button"
                onClick={() => openTab("post", "post-category")}
                className="text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-studio-accent-dark hover:underline"
              >
                {categoryList.find((c) => String(c.id) === form.categoryId)?.name ?? "Category"}
              </button>
            ) : null}
            <label htmlFor="post-title" className="sr-only">
              Title
            </label>
            <AutoTextarea
              id="post-title"
              value={form.title}
              onChange={(event) => set("title", event.target.value.replace(/\n/g, " "))}
              onKeyDown={(event) => {
                // Enter moves on to the body instead of inserting a line break.
                if (event.key === "Enter") {
                  event.preventDefault();
                  document.getElementById("post-excerpt")?.focus();
                }
              }}
              placeholder="Post title"
              className="border-0 bg-transparent p-0 text-[1.75rem] font-semibold leading-tight tracking-[-0.03em] text-studio-ink outline-none placeholder:text-studio-subtle/70 focus:shadow-none sm:text-[2.125rem]"
            />
            <label htmlFor="post-excerpt" className="sr-only">
              Excerpt
            </label>
            <AutoTextarea
              id="post-excerpt"
              value={form.excerpt}
              maxLength={300}
              onChange={(event) => set("excerpt", event.target.value)}
              placeholder="Add a short excerpt — it's shown on blog cards and in search results."
              className="peer border-0 bg-transparent p-0 text-[1.0625rem] leading-relaxed text-studio-ink-soft outline-none placeholder:text-studio-subtle focus:shadow-none"
            />
            <p
              className={cn(
                "text-right text-[0.6875rem] tabular-nums opacity-0 transition-opacity peer-focus:opacity-100",
                form.excerpt.length > 280 ? "text-studio-danger opacity-100" : "text-studio-subtle",
              )}
            >
              {form.excerpt.length}/300
            </p>
          </div>

          <span id="post-body-anchor" tabIndex={-1} className="block outline-none" />
          {readOnly ? (
            <div className="px-5 pb-6 sm:px-8">
              <ArticleBody html={form.content} />
            </div>
          ) : (
            <RichTextEditor bare value={form.content} onChange={(html) => set("content", html)} onUploadError={setError} />
          )}

          <footer className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-b-studio-card border-t border-studio-line-soft bg-studio-soft px-5 py-2.5 text-caption tabular-nums text-studio-muted sm:px-8">
            <span>{words.toLocaleString("en-CA")} words</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" aria-hidden />
              {readMinutes} min read
            </span>
            <span className="ml-auto hidden sm:inline">
              <kbd className="rounded border border-studio-line bg-white px-1 font-sans">Ctrl</kbd>+
              <kbd className="rounded border border-studio-line bg-white px-1 font-sans">S</kbd> to save
              {form.status === "draft" && slug ? " · drafts autosave" : ""}
            </span>
          </footer>
          </fieldset>
        </article>

        {/* ---------------------------------------------------------------- */}
        {/* Settings                                                          */}
        {/* ---------------------------------------------------------------- */}
        <aside
          id="post-settings"
          aria-label="Post settings"
          className={cn(
            "min-w-0 space-y-3 lg:sticky lg:top-[calc(var(--studio-header-h,3.5rem)+16px)] lg:max-h-[calc(100dvh-var(--studio-header-h,3.5rem)-6.5rem)] lg:overflow-y-auto lg:overscroll-contain lg:pb-2",
            !showSidebar && "lg:hidden",
          )}
        >
          <div role="tablist" aria-label="Settings" className="grid grid-cols-3 gap-1 rounded-[10px] border border-studio-line bg-white p-1 shadow-studio">
            {(
              [
                { id: "post", label: "Post", Icon: Settings2, badge: `${readyCount}/${readiness.length}` },
                { id: "seo", label: "SEO", Icon: Search, badge: `${seoScore}` },
                { id: "faq", label: "FAQ", Icon: HelpCircle, badge: form.faqItems.length ? String(form.faqItems.length) : null },
              ] as const
            ).map(({ id, label, Icon, badge }) => (
              <button
                key={id}
                type="button"
                role="tab"
                id={`post-tab-${id}`}
                aria-selected={tab === id}
                aria-controls={`post-panel-${id}`}
                onClick={() => setTab(id)}
                className={cn(
                  "inline-flex h-8 items-center justify-center gap-1.5 rounded-lg text-caption font-semibold transition-colors",
                  tab === id ? "bg-studio-ink text-white" : "text-studio-ink-soft hover:bg-studio-hover",
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden />
                {label}
                {badge ? (
                  <span
                    className={cn(
                      "rounded-full px-1.5 text-[0.625rem] tabular-nums",
                      tab === id ? "bg-white/20" : id === "seo" ? SEO_BADGE[seoTone] : "bg-studio-chip",
                    )}
                  >
                    {badge}
                  </span>
                ) : null}
              </button>
            ))}
          </div>

          {/* ------------------------------ Post ------------------------------ */}
          <div role="tabpanel" id="post-panel-post" aria-labelledby="post-tab-post" hidden={tab !== "post"} className="space-y-3">
          <fieldset disabled={readOnly} className="min-w-0 space-y-3">
            <Panel title="Publishing" description={isLive ? "Live on the blog." : isScheduled ? "Scheduled — hidden until the date below." : "Draft — not visible publicly."}>
              <FieldRow
                label="Publish date"
                htmlFor="post-publish-date"
                hint={isFuture ? "In the future — the post stays hidden until then." : "Leave empty to publish immediately."}
              >
                <input
                  id="post-publish-date"
                  type="datetime-local"
                  value={form.publishDate}
                  onChange={(event) => set("publishDate", event.target.value)}
                  className={inputClass}
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {[
                    { label: "Now", value: () => "" },
                    {
                      label: "Tomorrow 9 AM",
                      value: () => {
                        const d = new Date();
                        d.setDate(d.getDate() + 1);
                        d.setHours(9, 0, 0, 0);
                        return toLocalInput(d);
                      },
                    },
                    {
                      label: "Next Monday 9 AM",
                      value: () => {
                        const d = new Date();
                        d.setDate(d.getDate() + (((8 - d.getDay()) % 7) || 7));
                        d.setHours(9, 0, 0, 0);
                        return toLocalInput(d);
                      },
                    },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => set("publishDate", preset.value())}
                      className="h-7 rounded-full border border-studio-line bg-white px-2.5 text-[0.6875rem] font-semibold text-studio-ink-soft hover:bg-studio-hover hover:text-studio-ink"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </FieldRow>

              <FieldRow
                label="URL"
                htmlFor="post-slug"
                aside={
                  form.title.trim() ? (
                    <button
                      type="button"
                      onClick={() => set("slug", slugify(form.title))}
                      className="inline-flex items-center gap-1 text-[0.6875rem] font-semibold text-studio-muted hover:text-studio-ink"
                    >
                      <Wand2 className="h-3 w-3" aria-hidden />
                      From title
                    </button>
                  ) : null
                }
                hint={
                  post?.status === "published" ? (
                    <span className="text-studio-warning">Changing this breaks existing links to the post.</span>
                  ) : (
                    "Left empty, it's generated from the title."
                  )
                }
              >
                <div className="flex h-10 items-center overflow-hidden rounded-lg border border-studio-input bg-white focus-within:border-studio-accent-dark">
                  <span className="shrink-0 border-r border-studio-line-soft bg-studio-soft px-2.5 text-caption text-studio-muted">/blog/</span>
                  <input
                    id="post-slug"
                    value={form.slug}
                    onChange={(event) => set("slug", event.target.value)}
                    placeholder={slug || "auto-generated"}
                    className="h-full min-w-0 flex-1 border-0 bg-transparent px-2.5 text-small text-studio-ink outline-none placeholder:text-studio-subtle focus:shadow-none"
                  />
                </div>
              </FieldRow>
            </Panel>

            <Panel title="Organise">
              <FieldRow label="Category" htmlFor="post-category">
                <div className="flex gap-2">
                  <StudioSelect
                    id="post-category"
                    value={form.categoryId}
                    onChange={(event) => set("categoryId", event.target.value)}
                    className="min-w-0 flex-1"
                  >
                    <option value="">No category</option>
                    {categoryList.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </StudioSelect>
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryError(null);
                      setAddingCategory(true);
                    }}
                    aria-label="Add a category"
                    title="Add a category"
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-studio-input bg-white text-studio-ink-soft hover:bg-studio-hover hover:text-studio-ink"
                  >
                    <Plus className="h-4 w-4" aria-hidden />
                  </button>
                </div>
              </FieldRow>

              <FieldRow label="Tags" htmlFor="post-tags" hint="Press Enter or comma to add." aside={<Count n={parseTags(form.tags).length} />}>
                <TagInput id="post-tags" value={form.tags} onChange={(value) => set("tags", value)} />
              </FieldRow>

              <FieldRow
                label="Video"
                htmlFor="post-video"
                hint={
                  video === "unknown" ? (
                    <span className="text-studio-warning">That doesn&apos;t look like a YouTube or Vimeo link.</span>
                  ) : video ? (
                    `${video} video — shown above the article.`
                  ) : (
                    "YouTube or Vimeo link, shown above the article."
                  )
                }
              >
                <input
                  id="post-video"
                  value={form.embedUrl}
                  onChange={(event) => set("embedUrl", event.target.value)}
                  placeholder="https://youtube.com/watch?v=…"
                  className={inputClass}
                />
              </FieldRow>
            </Panel>

            <Panel
              title="Ready to publish?"
              description="Click an item to jump to it."
              actions={
                <StatusBadge tone={readyCount === readiness.length ? "success" : "neutral"} dot={false}>
                  {readyCount}/{readiness.length}
                </StatusBadge>
              }
            >
              <CheckList items={readiness} />
            </Panel>
          </fieldset>
          </div>

          {/* ------------------------------ SEO ------------------------------- */}
          <div role="tabpanel" id="post-panel-seo" aria-labelledby="post-tab-seo" hidden={tab !== "seo"} className="space-y-3">
          <fieldset disabled={readOnly} className="min-w-0 space-y-3">
            <Panel title="Search preview" description="Roughly how Google shows this post.">
              <div className="rounded-[10px] border border-studio-line-soft bg-studio-soft p-3">
                <p className="truncate text-[0.75rem] text-studio-muted">
                  Blog › <span className="text-studio-ink-soft">{effectiveSlug || "post-url"}</span>
                </p>
                <p className="mt-0.5 line-clamp-2 text-[1.0625rem] leading-snug text-[#1a0dab]">{seoTitle || "Post title"}</p>
                <p className="mt-1 line-clamp-2 text-caption text-studio-ink-soft">
                  {seoDescription || "Add an excerpt or meta description to control this text."}
                </p>
              </div>
              <div className="overflow-hidden rounded-[10px] border border-studio-line-soft">
                {form.thumbnailUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={form.thumbnailUrl} alt="" className="aspect-[1.91/1] w-full object-cover" />
                ) : (
                  <div className="grid aspect-[1.91/1] w-full place-items-center bg-studio-soft text-caption text-studio-subtle">No cover image</div>
                )}
                <div className="border-t border-studio-line-soft bg-white p-2.5">
                  <p className="text-[0.625rem] uppercase tracking-[0.1em] text-studio-subtle">Social share</p>
                  <p className="truncate text-small font-semibold text-studio-ink">{seoTitle || "Post title"}</p>
                  <p className="line-clamp-1 text-caption text-studio-muted">{seoDescription || "—"}</p>
                </div>
              </div>
            </Panel>

            <Panel title="Meta">
              <FieldRow label="Focus keyword" htmlFor="post-focus-keyword">
                <input
                  id="post-focus-keyword"
                  value={form.focusKeyword}
                  onChange={(event) => set("focusKeyword", event.target.value)}
                  placeholder="e.g. toronto condo prices"
                  className={inputClass}
                />
              </FieldRow>
              <FieldRow
                label="SEO title"
                htmlFor="post-seo-title"
                aside={
                  !form.seoTitle && form.title ? <span className="text-[0.6875rem] text-studio-subtle">Using post title</span> : null
                }
              >
                <input
                  id="post-seo-title"
                  value={form.seoTitle}
                  onChange={(event) => set("seoTitle", event.target.value)}
                  placeholder={form.title || "Post title"}
                  className={inputClass}
                />
                <LengthMeter value={seoTitle.length} min={30} max={60} />
              </FieldRow>
              <FieldRow
                label="Meta description"
                htmlFor="post-seo-description"
                aside={
                  !form.seoDescription && form.excerpt ? <span className="text-[0.6875rem] text-studio-subtle">Using excerpt</span> : null
                }
              >
                <textarea
                  id="post-seo-description"
                  value={form.seoDescription}
                  onChange={(event) => set("seoDescription", event.target.value)}
                  rows={3}
                  placeholder={toPlainText(form.excerpt) || "Summarise the post in a sentence or two."}
                  className={textareaClass}
                />
                <LengthMeter value={seoDescription.length} min={120} max={155} />
              </FieldRow>
              <FieldRow label="Canonical URL" htmlFor="post-canonical" hint="Only if this was published elsewhere first.">
                <input
                  id="post-canonical"
                  value={form.seoCanonicalUrl}
                  onChange={(event) => set("seoCanonicalUrl", event.target.value)}
                  placeholder="https://…"
                  className={inputClass}
                />
              </FieldRow>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-studio-line-soft p-2.5 text-small text-studio-ink hover:bg-studio-hover">
                <input
                  type="checkbox"
                  checked={form.seoNoindex}
                  onChange={(event) => set("seoNoindex", event.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-studio-ink"
                />
                <span>
                  Hide from search engines
                  <span className="block text-caption text-studio-muted">The post stays readable at its URL.</span>
                </span>
              </label>
            </Panel>

            <Panel
              title="SEO checklist"
              actions={
                <StatusBadge tone={seoTone} dot={false}>
                  {seoScore}%
                </StatusBadge>
              }
            >
              <CheckList items={seoChecks} />
            </Panel>
          </fieldset>
          </div>

          {/* ------------------------------ FAQ ------------------------------- */}
          <div role="tabpanel" id="post-panel-faq" aria-labelledby="post-tab-faq" hidden={tab !== "faq"} className="space-y-3">
            <FaqPanel items={form.faqItems} onChange={(items) => set("faqItems", items)} readOnly={readOnly} />
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmPublish}
        onClose={() => setConfirmPublish(false)}
        onConfirm={() => void handlePublish()}
        title={isFuture ? "Schedule this post?" : "Publish this post?"}
        confirmLabel={isFuture ? "Schedule" : "Publish now"}
        busy={saving}
      >
        {isFuture ? (
          <p>
            It will appear on the blog at <strong className="text-ink">{scheduledFor?.toLocaleString("en-CA")}</strong> and stay hidden until
            then.
          </p>
        ) : (
          <p>
            It will be live immediately at <strong className="text-ink">/blog/{form.slug || slug || "…"}</strong> and visible to anyone.
          </p>
        )}
        {readyCount < readiness.length ? (
          <p className="mt-2 text-caption text-studio-warning">
            Still missing:{" "}
            {readiness
              .filter((c) => !c.ok)
              .map((c) => c.label.toLowerCase())
              .join(", ")}
            .
          </p>
        ) : null}
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmUnpublish}
        onClose={() => setConfirmUnpublish(false)}
        onConfirm={() => {
          void handleUnpublish().then(() => setConfirmUnpublish(false));
        }}
        title="Unpublish this post?"
        confirmLabel="Move to draft"
        tone="danger"
        busy={saving}
      >
        <p>
          <strong className="text-ink">{form.title || "This post"}</strong> will leave the public blog. Anyone with the link will no longer see
          it.
        </p>
      </ConfirmDialog>

      <PromptDialog
        open={addingCategory}
        onClose={() => setAddingCategory(false)}
        onSubmit={(name) => void addCategory(name)}
        title="New category"
        description="It's selected for this post and available on every post after."
        label="Category name"
        placeholder="e.g. Market reports"
        submitLabel="Add category"
        busy={creatingCategory}
        error={categoryError}
      />
    </div>
  );
}

const SEO_BADGE = {
  success: "bg-studio-success-soft text-studio-success",
  warning: "bg-studio-warning-soft text-studio-warning",
  danger: "bg-studio-danger-soft text-studio-danger",
} as const;

function Count({ n }: { n: number }) {
  return n ? <span className="text-[0.6875rem] tabular-nums text-studio-subtle">{n}</span> : null;
}

function FaqPanel({
  items,
  onChange,
  readOnly = false,
}: {
  items: FaqItem[];
  onChange: (items: FaqItem[]) => void;
  readOnly?: boolean;
}) {
  function update(index: number, patch: Partial<FaqItem>) {
    onChange(items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function add() {
    onChange([...items, { question: "", answer: "" }]);
    window.requestAnimationFrame(() => document.getElementById(`faq-q-${items.length}`)?.focus());
  }

  return (
    <Panel
      title="FAQ"
      description="Optional Q&A shown with the article. Helps it appear as rich results in search."
      actions={
        items.length && !readOnly ? (
          <StudioButton size="xs" variant="secondary" onClick={add}>
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Add
          </StudioButton>
        ) : null
      }
    >
      {items.length === 0 ? (
        <div className="rounded-[10px] border border-dashed border-studio-line bg-studio-soft px-4 py-6 text-center">
          <HelpCircle className="mx-auto h-5 w-5 text-studio-subtle" aria-hidden />
          <p className="mt-2 text-small font-medium text-studio-ink">No questions yet</p>
          <p className="mt-0.5 text-caption text-studio-muted">Answer what readers commonly ask about this topic.</p>
          {readOnly ? null : (
            <StudioButton size="sm" variant="secondary" onClick={add} className="mt-3">
              <Plus className="h-3.5 w-3.5" aria-hidden />
              Add a question
            </StudioButton>
          )}
        </div>
      ) : (
        <ol className="space-y-2.5">
          {items.map((item, index) => (
            <li key={index} className="rounded-[10px] border border-studio-line bg-studio-soft p-2.5">
              <div className="mb-2 flex items-center gap-2">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-white text-[0.625rem] font-semibold tabular-nums text-studio-muted ring-1 ring-studio-line">
                  {index + 1}
                </span>
                <span className="text-caption font-semibold text-studio-muted">Question {index + 1}</span>
                {readOnly ? null : (
                  <button
                    type="button"
                    onClick={() => onChange(items.filter((_, i) => i !== index))}
                    aria-label={`Remove question ${index + 1}`}
                    title="Remove"
                    className="ml-auto grid h-7 w-7 place-items-center rounded-md text-studio-muted hover:bg-studio-danger-soft hover:text-studio-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  </button>
                )}
              </div>
              <label htmlFor={`faq-q-${index}`} className="sr-only">
                Question {index + 1}
              </label>
              <input
                id={`faq-q-${index}`}
                value={item.question}
                onChange={(event) => update(index, { question: event.target.value })}
                readOnly={readOnly}
                placeholder="Question"
                className={cn(inputClass, "font-medium")}
              />
              <label htmlFor={`faq-a-${index}`} className="sr-only">
                Answer {index + 1}
              </label>
              <AutoTextarea
                id={`faq-a-${index}`}
                value={item.answer}
                onChange={(event) => update(index, { answer: event.target.value })}
                readOnly={readOnly}
                placeholder="Answer"
                className={cn(textareaClass, "mt-2 min-h-[4.5rem]")}
              />
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
