"use client";

import { useEffect } from "react";
import { StudioPage } from "@/components/studio/chrome";
import { StudioButton } from "@/components/studio/StudioButton";

export default function StudioError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Studio route error:", error);
  }, [error]);

  return (
    <StudioPage
      title="Something went wrong"
      description="The admin page failed to load. Try again, or refresh if this keeps happening."
    >
      <div className="rounded-studio-card border border-studio-danger-line bg-studio-danger-soft p-4">
        <p className="text-small text-studio-ink">{error.message || "Unexpected studio error."}</p>
        <div className="mt-3">
          <StudioButton type="button" variant="secondary" onClick={reset}>
            Retry
          </StudioButton>
        </div>
      </div>
    </StudioPage>
  );
}
