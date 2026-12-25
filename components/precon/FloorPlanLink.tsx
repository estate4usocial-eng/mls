"use client";

import { trackPreconActivity } from "@/lib/activity/client";
import { Spinner } from "@/components/ui/Button";
import { usePreconDocument } from "@/components/precon/usePreconDocument";

/**
 * Compact gated floor-plan trigger for a home-collection table row. Same gate
 * and view-only viewer as the action bar (see usePreconDocument).
 */
export function FloorPlanLink({ projectId, label }: { projectId: number; label: string }) {
  const { open, state, viewer } = usePreconDocument(projectId);

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => {
          trackPreconActivity(projectId, "floor_plans");
          open("floor_plan", undefined, undefined, "Floor plans");
        }}
        aria-label={label}
        disabled={state.status === "loading"}
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-control border border-line px-2.5 py-1 text-caption font-medium text-ink transition-colors hover:border-navy hover:text-navy disabled:opacity-60"
      >
        {state.status === "loading" && <Spinner className="h-3 w-3" />}
        Floor plan
      </button>
      {state.status === "error" && (
        <span role="alert" className="max-w-[12rem] text-right text-caption text-negative">
          {state.message}
        </span>
      )}
      {viewer}
    </span>
  );
}
