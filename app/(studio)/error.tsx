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
      <div className="rounded-xl border border-[#fed3d1] bg-[#fff4f4] p-4">
        <p className="text-small text-[#202223]">{error.message || "Unexpected studio error."}</p>
        <div className="mt-3">
          <StudioButton type="button" variant="secondary" onClick={reset}>
            Retry
          </StudioButton>
        </div>
      </div>
    </StudioPage>
  );
}
