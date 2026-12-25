"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { useReauthFetch } from "@/components/studio/ReauthProvider";
import { StudioButton, type StudioButtonSize, type StudioButtonVariant } from "@/components/studio/StudioButton";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { errorDetail } from "@/lib/studio/access";
import { csvFallbackName, filenameFromDisposition } from "@/lib/studio/csv";
import { isReauthCancelled } from "@/lib/studio/reauth";

/**
 * Downloads a Studio CSV export (`<m>.export` plus step-up re-auth).
 *
 * Fetched rather than a plain download link, so a failure (signed out, no
 * permission, server not updated) shows a message instead of the browser
 * saving the error page as a broken file. `useReauthFetch` sends the cached
 * re-auth token and, on `reauth_required`, asks for a code and retries the
 * download once. Cancelling that dialog just stops, without an error.
 *
 * The file name comes from the server's `Content-Disposition` (passed through
 * by the proxy), else `homeatlas-<subject>-<date>.csv`.
 */
export function ExportCsvButton({
  href,
  subject,
  label = "Export CSV",
  title,
  variant = "secondary",
  size = "md",
}: {
  href: string;
  /** What is exported, for the fallback file name and messages ("users"). */
  subject: string;
  label?: string;
  title?: string;
  variant?: StudioButtonVariant;
  size?: StudioButtonSize;
}) {
  const feedback = useStudioFeedback();
  const reauthFetch = useReauthFetch();
  const [busy, setBusy] = useState(false);

  async function download() {
    setBusy(true);
    try {
      const response = await reauthFetch(href, { cache: "no-store", headers: { Accept: "text/csv, application/json" } });
      if (!response.ok) {
        const body: unknown = await response.json().catch(() => null);
        const fallback =
          response.status === 404
            ? "This export isn't available on the server yet."
            : response.status === 429
              ? "Too many exports this hour. Try again later."
              : `Could not export ${subject}. Try again in a moment.`;
        feedback.toast(errorDetail(body, fallback), { error: true });
        return;
      }
      const blob = await response.blob();
      const filename = filenameFromDisposition(response.headers.get("Content-Disposition"), csvFallbackName(subject));
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      // Give the browser a moment to start the download before freeing it.
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (error) {
      if (isReauthCancelled(error)) return;
      feedback.toast(`Could not export ${subject}. Check your connection and try again.`, { error: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <StudioButton variant={variant} size={size} onClick={() => void download()} loading={busy} title={title}>
      {busy ? null : <Download className="h-4 w-4" aria-hidden="true" />}
      {label}
    </StudioButton>
  );
}
