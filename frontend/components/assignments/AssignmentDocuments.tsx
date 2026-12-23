"use client";

import { useState } from "react";
import { SectionCard } from "@/components/ui/SectionCard";
import {
  ASSIGNMENT_DOCUMENT_LABELS,
  type AssignmentDocumentType,
} from "@/lib/api/assignments";
import { usePhoneGate } from "@/lib/hooks/usePhoneGate";
import { fetchJson } from "@/lib/queries/fetcher";

type FileLink = { name: string; url: string };
type DocState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; files: FileLink[] }
  | { status: "error"; message: string };

const DESCRIPTIONS: Record<AssignmentDocumentType, string> = {
  floor_plan: "Layout and room sizes for this unit.",
  features_finishes: "The builder's standard features and finishes.",
  site_plan: "Where the unit sits in the community.",
};

/**
 * Floor plans, features & finishes and site plan for an assignment. Like
 * pre-con documents, they open after a one-time phone verification; each
 * card then lists its files as ordinary links.
 */
export function AssignmentDocuments({
  listingId,
  documents,
}: {
  listingId: number;
  documents: Record<AssignmentDocumentType, number>;
}) {
  const types = (Object.keys(ASSIGNMENT_DOCUMENT_LABELS) as AssignmentDocumentType[]).filter(
    (type) => documents[type] > 0,
  );
  if (types.length === 0) return null;
  return (
    <SectionCard
      id="documents"
      title="Floor plans & documents"
      description="Unlocks after a one-time phone verification."
    >
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {types.map((type) => (
          <DocumentCard key={type} listingId={listingId} type={type} count={documents[type]} />
        ))}
      </ul>
    </SectionCard>
  );
}

function DocumentCard({ listingId, type, count }: { listingId: number; type: AssignmentDocumentType; count: number }) {
  const { gate } = usePhoneGate();
  const [state, setState] = useState<DocState>({ status: "idle" });

  function request() {
    gate(async () => {
      setState({ status: "loading" });
      try {
        const body = await fetchJson<{ files?: FileLink[] }>(`/api/assignments/${listingId}/document`, {
          method: "POST",
          body: { type },
          fallback: "Could not open the document. Please try again.",
        });
        const files = (body?.files ?? []).filter((file) => file.url);
        setState(files.length ? { status: "ready", files } : { status: "error", message: "This document is not available yet." });
      } catch (error) {
        setState({ status: "error", message: error instanceof Error ? error.message : "Could not open the document." });
      }
    });
  }

  const label = ASSIGNMENT_DOCUMENT_LABELS[type];
  return (
    <li className="flex flex-col rounded-control border border-line bg-surface p-4">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-control bg-navy/10 text-navy">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
            <path d="M14 3v5h5M9 13h6M9 17h4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </span>
        <div className="min-w-0">
          <p className="text-small font-semibold text-ink">{label}</p>
          <p className="text-caption text-ink-muted">
            {DESCRIPTIONS[type]} {count > 1 ? `${count} files.` : ""}
          </p>
        </div>
      </div>
      {state.status === "ready" ? (
        <ul className="mt-3 space-y-1.5">
          {state.files.map((file, index) => (
            <li key={file.url}>
              <a
                href={file.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-small font-semibold text-navy underline underline-offset-2"
              >
                Open {state.files.length > 1 ? `${label.toLowerCase()} ${index + 1}` : label.toLowerCase()}
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <button
          type="button"
          onClick={request}
          disabled={state.status === "loading"}
          className="mt-3 inline-flex h-10 items-center justify-center rounded-control bg-navy px-4 text-small font-semibold text-white transition-colors hover:bg-navy-deep disabled:opacity-60"
        >
          {state.status === "loading" ? "Opening…" : `Get ${label.toLowerCase()}`}
        </button>
      )}
      {state.status === "error" ? (
        <p className="mt-2 text-caption text-negative" role="alert">
          {state.message}
        </p>
      ) : null}
    </li>
  );
}
