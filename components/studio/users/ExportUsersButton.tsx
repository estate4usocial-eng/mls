"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { StudioButton } from "@/components/studio/StudioButton";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";

/**
 * Downloads the Studio user list as CSV with the list's current filters.
 *
 * Fetched rather than a plain download link, so a failure (signed out, server
 * not updated) shows a message instead of the browser saving the error page
 * as a broken file.
 */
export function ExportUsersButton({ href, filtered }: { href: string; filtered: boolean }) {
  const feedback = useStudioFeedback();
  const [busy, setBusy] = useState(false);

  async function download() {
    setBusy(true);
    try {
      const response = await fetch(href, { cache: "no-store" });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        feedback.toast(body?.error || "Could not export users. Try again in a moment.", { error: true });
        return;
      }
      const blob = await response.blob();
      const disposition = response.headers.get("Content-Disposition") ?? "";
      const filename = /filename="?([^";]+)"?/i.exec(disposition)?.[1] ?? "homeatlas-users.csv";
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      // Give the browser a moment to start the download before freeing it.
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      feedback.toast("Could not export users. Check your connection and try again.", { error: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <StudioButton
      variant="secondary"
      onClick={() => void download()}
      loading={busy}
      title={filtered ? "Download the users matching these filters as a CSV file" : "Download all users as a CSV file"}
    >
      {busy ? null : <Download className="h-4 w-4" aria-hidden="true" />}
      Export CSV
    </StudioButton>
  );
}
