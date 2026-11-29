"use client";

import { useEffect } from "react";
import { StudioPage } from "@/components/studio/chrome";
import { Button } from "@/components/ui/Button";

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
      <div className="rounded-control border border-negative/25 bg-negative-soft p-4">
        <p className="text-small text-ink">{error.message || "Unexpected studio error."}</p>
        <div className="mt-3">
          <Button type="button" variant="secondary" onClick={reset}>
            Retry
          </Button>
        </div>
      </div>
    </StudioPage>
  );
}
