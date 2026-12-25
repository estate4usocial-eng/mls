"use client";

import { useState, type ReactNode } from "react";
import { Check, Copy, Download } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { StudioButton } from "@/components/studio/StudioButton";
import { BACKUP_CODES_FILENAME, backupCodesText } from "@/lib/auth/mfa";

/**
 * Ten one-time backup codes, shown once: right after setting up an
 * authenticator (sign-in dialog) and after "Regenerate backup codes" (Studio →
 * Security). Copy and "Download .txt" help the person keep them; the
 * "I've saved these codes" tick is what the parent's Continue / Done waits on.
 */
export function BackupCodesSheet({
  codes,
  email,
  acknowledged,
  onAcknowledgedChange,
  tone = "site",
  idPrefix = "backup-codes",
}: {
  codes: readonly string[];
  /** Written into the downloaded file so it says which account it's for. */
  email?: string;
  acknowledged: boolean;
  onAcknowledgedChange: (value: boolean) => void;
  /** Public sign-in dialog or Studio chrome. */
  tone?: "site" | "studio";
  idPrefix?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function copy() {
    setProblem(null);
    try {
      await navigator.clipboard.writeText(codes.join("\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setProblem("Couldn't copy here. Select the codes and copy them, or download the file.");
    }
  }

  function download() {
    setProblem(null);
    try {
      const blob = new Blob([backupCodesText(codes, { email })], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = BACKUP_CODES_FILENAME;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      setProblem("Couldn't download the file. Copy the codes instead.");
    }
  }

  const checkboxId = `${idPrefix}-saved`;

  return (
    <div className="space-y-4">
      <ol
        aria-label="Backup codes"
        className={
          tone === "studio"
            ? "grid grid-cols-2 gap-x-4 gap-y-2 rounded-[10px] border border-studio-line bg-studio-soft p-4"
            : "grid grid-cols-2 gap-x-4 gap-y-2 rounded-control border border-line bg-surface-alt p-4"
        }
      >
        {codes.map((code) => (
          <li key={code} className="select-all text-center font-mono text-small tracking-[0.12em] text-ink">
            {code}
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap gap-2">
        <ActionButton tone={tone} onClick={() => void copy()} icon={copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}>
          {copied ? "Copied" : "Copy codes"}
        </ActionButton>
        <ActionButton tone={tone} onClick={download} icon={<Download className="h-4 w-4" aria-hidden />}>
          Download .txt
        </ActionButton>
      </div>
      <p aria-live="polite" className="sr-only">
        {copied ? "Backup codes copied." : ""}
      </p>
      {problem ? (
        <p role="alert" className="text-caption text-negative">
          {problem}
        </p>
      ) : null}

      <label htmlFor={checkboxId} className="flex cursor-pointer items-start gap-3">
        <input
          id={checkboxId}
          type="checkbox"
          checked={acknowledged}
          onChange={(event) => onAcknowledgedChange(event.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-navy)]"
        />
        <span className="text-small text-ink">I&apos;ve saved these codes somewhere safe</span>
      </label>
    </div>
  );
}

function ActionButton({
  tone,
  onClick,
  icon,
  children,
}: {
  tone: "site" | "studio";
  onClick: () => void;
  icon: ReactNode;
  children: ReactNode;
}) {
  if (tone === "studio") {
    return (
      <StudioButton type="button" variant="secondary" size="sm" onClick={onClick}>
        {icon}
        {children}
      </StudioButton>
    );
  }
  return (
    <Button type="button" variant="secondary" size="sm" onClick={onClick}>
      {icon}
      {children}
    </Button>
  );
}
