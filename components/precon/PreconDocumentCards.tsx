"use client";

import type { ReactNode } from "react";
import { usePreconDocument } from "@/components/precon/usePreconDocument";
import { SectionCard } from "@/components/ui/SectionCard";
import type { PreconDocumentType } from "@/lib/api/preconstruction";
import type { PreconAttachment, PreconDocuments } from "@/lib/precon/parse";
import { trackPreconActivity } from "@/lib/activity/client";
import { cn } from "@/lib/utils/cn";

const GATED: Array<{ type: PreconDocumentType; key: keyof PreconDocuments; title: string; subtitle: string }> = [
  { type: "price_list", key: "priceList", title: "Price list", subtitle: "PDF document · Updated pricing" },
  { type: "floor_plan", key: "floorPlan", title: "Floor plans", subtitle: "PDF document · Available layouts" },
  { type: "brochure", key: "brochure", title: "Brochure", subtitle: "PDF document · Features & finishes" },
];

/**
 * "Download project documents": the developer's price list, floor plans and
 * brochure (behind the same phone gate as the sidebar buttons — the backend
 * enforces it too), then any public files attached to the project in Studio.
 */
export function PreconDocumentCards({
  projectId,
  documents,
  files,
  typePlans = [],
}: {
  projectId: number;
  documents: PreconDocuments;
  files: PreconAttachment[];
  /** Home types with their own (gated) floor plan: name, and the plan's stored title. */
  typePlans?: Array<{ name: string; plan: string }>;
}) {
  const { open, state, reset } = usePreconDocument(projectId);
  // With per-type floor plans, one card per type replaces the single "Floor plans" card.
  const cards: Array<{ type: PreconDocumentType; homeType?: string; title: string; subtitle: string }> = GATED.filter(
    (doc) => documents[doc.key] && !(doc.type === "floor_plan" && typePlans.length > 0),
  ).map(({ type, title, subtitle }) => ({ type, title, subtitle }));
  if (documents.floorPlan) {
    const at = cards.findIndex((card) => card.type === "brochure");
    cards.splice(at < 0 ? cards.length : at, 0, ...typePlans.map(({ name, plan }) => ({
      type: "floor_plan" as const,
      homeType: plan,
      title: `${name} floor plans`,
      subtitle: "PDF document · Layouts for this home type",
    })));
  }
  const anyGated = cards.length > 0;
  if (!anyGated && files.length === 0) return null;

  function download(type: PreconDocumentType, homeType?: string) {
    if (type !== "brochure") trackPreconActivity(projectId, type === "floor_plan" ? "floor_plans" : "pricing");
    open(type, homeType);
  }
  const isFor = (doc: { type: PreconDocumentType; homeType?: string }) =>
    state.status !== "idle" && state.type === doc.type && (state.homeType ?? "") === (doc.homeType ?? "");

  return (
    <SectionCard id="documents" title="Download project documents" description="Price lists and floor plans unlock after a one-time phone verification.">
      <div className="space-y-6">
        {anyGated ? (
          <div>
            <h3 className="text-small font-semibold text-ink">Price list &amp; floor plans</h3>
            <p className="mt-0.5 text-caption text-ink-muted">The latest pricing and layouts from the developer.</p>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {cards.map((doc) => {
                const loading = state.status === "loading" && isFor(doc);
                const ready = state.status === "ready" && isFor(doc) ? state.url : null;
                return (
                  <DocCard key={`${doc.type}-${doc.homeType ?? ""}`} title={doc.title} subtitle={doc.subtitle}>
                    {ready ? (
                      <a href={ready} target="_blank" rel="noopener noreferrer" onClick={reset} className={buttonClass("ready")}>
                        Open {doc.title.toLowerCase()} ↗
                      </a>
                    ) : (
                      <button type="button" onClick={() => download(doc.type, doc.homeType)} disabled={loading} aria-busy={loading} className={buttonClass("primary")}>
                        {loading ? "Opening…" : "Download ↓"}
                      </button>
                    )}
                  </DocCard>
                );
              })}
            </ul>
            {state.status === "error" ? (
              <p role="alert" className="mt-3 rounded-control bg-negative-soft px-3 py-2 text-caption text-negative">
                {state.message}{" "}
                <button type="button" onClick={reset} className="font-semibold underline">
                  Dismiss
                </button>
              </p>
            ) : null}
          </div>
        ) : null}

        {files.length ? (
          <div>
            <h3 className="text-small font-semibold text-ink">Features, finishes &amp; site plan</h3>
            <p className="mt-0.5 text-caption text-ink-muted">Other project files — free to download.</p>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {files.map((file, index) => (
                <DocCard
                  key={`${file.url}-${index}`}
                  title={file.title || fileName(file.url)}
                  subtitle={`${kindOf(file)} document`}
                >
                  <a href={file.url} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary")}>
                    Download ↓
                  </a>
                </DocCard>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </SectionCard>
  );
}

function DocCard({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <li className="flex flex-col rounded-control border border-line bg-surface p-4">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-9 shrink-0 place-items-center rounded-md bg-negative-soft text-[0.625rem] font-bold tracking-wide text-negative" aria-hidden="true">
          PDF
        </span>
        <div className="min-w-0">
          <p className="truncate text-small font-semibold text-ink" title={title}>
            {title}
          </p>
          <p className="text-caption text-ink-muted">{subtitle}</p>
        </div>
      </div>
      <div className="mt-4">{children}</div>
    </li>
  );
}

function buttonClass(variant: "primary" | "secondary" | "ready") {
  return cn(
    "inline-flex h-10 w-full items-center justify-center rounded-control text-caption font-semibold uppercase tracking-wide transition-colors disabled:opacity-60",
    variant === "primary" && "bg-navy text-white hover:bg-navy-deep",
    variant === "secondary" && "border border-line bg-surface text-ink hover:border-navy",
    variant === "ready" && "bg-positive-soft text-positive",
  );
}

function fileName(url: string) {
  try {
    return decodeURIComponent(url.split("?")[0].split("/").pop() || "Project file");
  } catch {
    return "Project file";
  }
}

function kindOf(file: PreconAttachment) {
  if (file.mimeType?.includes("pdf") || /\.pdf(\?|$)/i.test(file.url)) return "PDF";
  const ext = file.url.split("?")[0].split(".").pop();
  return ext && ext.length <= 5 ? ext.toUpperCase() : "File";
}
