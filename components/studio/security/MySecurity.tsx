"use client";

import { useState } from "react";
import { KeyRound, LogIn, ShieldAlert, ShieldCheck } from "lucide-react";
import { BackupCodesSheet } from "@/components/auth/BackupCodesSheet";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { StudioButton } from "@/components/studio/StudioButton";
import { Banner, Card, CardHeader, StatusBadge } from "@/components/studio/ui";
import { formatDay } from "@/components/studio/users/format";
import { ConfirmDialog } from "@/components/ui/Dialogs";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/States";
import { useMfaStatus, useMyLogins, useRegenerateBackupCodes } from "@/lib/queries/access";
import { BACKUP_CODES_PER_SET } from "@/lib/studio/access";
import { isReauthCancelled } from "@/lib/studio/reauth";
import { LoginHistoryDialog, LoginHistoryList, LoginHistorySkeleton } from "./LoginHistory";
import { useHydrated } from "./useHydrated";
import { EmptyPanel, QueryErrorBanner, type SecurityViewer } from "./shared";

/** Recent sign-ins shown on the card; the dialog has the rest. */
const RECENT_LOGINS = 5;
/** Few enough backup codes left to suggest a new set. */
const LOW_BACKUP_CODES = 3;

/**
 * "My security" (RBAC Phase 2), on /studio/security for every Studio member:
 * their own two-step verification, a fresh set of backup codes (re-auth
 * required; shown once), and their recent sign-ins.
 */
export function MySecurity({ viewer }: { viewer: SecurityViewer }) {
  const hydrated = useHydrated();
  const [historyOpen, setHistoryOpen] = useState(false);

  return (
    <Card>
      <CardHeader
        title="My security"
        description="Your two-step verification and where your account has signed in."
      />
      <div className="mt-5 grid items-start gap-6 lg:grid-cols-2">
        <MfaPanel viewer={viewer} />
        <RecentSignIns viewer={viewer} onSeeAll={() => setHistoryOpen(true)} />
      </div>
      {hydrated && historyOpen ? (
        <LoginHistoryDialog viewerId={viewer.id} member={null} onClose={() => setHistoryOpen(false)} />
      ) : null}
    </Card>
  );
}

function MfaPanel({ viewer }: { viewer: SecurityViewer }) {
  const feedback = useStudioFeedback();
  const hydrated = useHydrated();
  const status = useMfaStatus(viewer.id);
  const regenerate = useRegenerateBackupCodes(viewer.id);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);

  async function makeNewCodes() {
    setConfirmError(null);
    try {
      const fresh = await regenerate.mutateAsync();
      setConfirmOpen(false);
      setCodes(fresh);
    } catch (error) {
      if (isReauthCancelled(error)) return;
      setConfirmError(error instanceof Error ? error.message : "Could not create new backup codes.");
    }
  }

  return (
    <section aria-labelledby="my-security-mfa" className="space-y-4">
      <h3 id="my-security-mfa" className="text-[0.9375rem] font-[650] tracking-[-0.025em] text-studio-ink">
        Two-step verification
      </h3>

      {status.isPending ? (
        <div role="status" aria-label="Loading two-step verification" className="space-y-3">
          <div className="flex items-center gap-3">
            <Skeleton className="h-10 w-10 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3 w-32" />
            </div>
          </div>
          <Skeleton className="h-9 w-48" />
        </div>
      ) : status.isError ? (
        <QueryErrorBanner
          title="Couldn't load two-step verification"
          error={status.error}
          onRetry={() => void status.refetch()}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={
                status.data.enrolled
                  ? "grid h-10 w-10 place-items-center rounded-full bg-studio-success-soft text-studio-success"
                  : "grid h-10 w-10 place-items-center rounded-full bg-studio-warning-soft text-studio-warning"
              }
              aria-hidden
            >
              {status.data.enrolled ? <ShieldCheck className="h-5 w-5" /> : <ShieldAlert className="h-5 w-5" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 font-semibold text-studio-ink">
                {status.data.enrolled ? "Authenticator app" : "Not set up"}
                <StatusBadge tone={status.data.enrolled ? "success" : "warning"}>
                  {status.data.enrolled ? "On" : "Off"}
                </StatusBadge>
              </p>
              <p className="mt-0.5 text-caption text-studio-muted">
                {status.data.enrolled
                  ? status.data.confirmed_at
                    ? `Set up on ${formatDay(status.data.confirmed_at)}. You enter a code from the app each time you sign in.`
                    : "You enter a code from the app each time you sign in."
                  : "You'll be asked to set it up the next time you sign in."}
              </p>
            </div>
          </div>

          {status.data.enrolled ? (
            <div className="rounded-[10px] border border-studio-line bg-studio-soft p-[13px]">
              <div className="flex flex-wrap items-center gap-3">
                <KeyRound className="h-4 w-4 shrink-0 text-studio-ink-soft" aria-hidden />
                <p className="min-w-0 flex-1 text-small text-studio-ink">
                  <span className="font-semibold tabular-nums">{status.data.backup_codes_remaining}</span> of{" "}
                  {BACKUP_CODES_PER_SET} backup codes left
                </p>
                <StudioButton
                  variant="secondary"
                  size="xs"
                  onClick={() => {
                    setConfirmError(null);
                    setConfirmOpen(true);
                  }}
                >
                  Regenerate backup codes
                </StudioButton>
              </div>
              <p className="mt-2 text-caption text-studio-muted">
                Each backup code signs you in once when you can&apos;t reach your authenticator app.
              </p>
            </div>
          ) : null}

          {status.data.enrolled && status.data.backup_codes_remaining <= LOW_BACKUP_CODES ? (
            <Banner tone="warning" title={status.data.backup_codes_remaining === 0 ? "No backup codes left" : "Running low on backup codes"}>
              Make a new set so you can still sign in if you lose your phone.
            </Banner>
          ) : null}
        </>
      )}

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => void makeNewCodes()}
        title="Make new backup codes?"
        confirmLabel="Make new codes"
        busy={regenerate.isPending}
        error={confirmError}
      >
        <p>
          Your current backup codes stop working straight away. You&apos;ll confirm it&apos;s you with a code from your
          authenticator app, then see the new codes once.
        </p>
      </ConfirmDialog>

      {hydrated && codes ? (
        <NewCodesDialog
          codes={codes}
          email={viewer.email}
          onClose={() => {
            setCodes(null);
            feedback.toast("New backup codes are ready. The old ones no longer work.");
          }}
        />
      ) : null}
    </section>
  );
}

function NewCodesDialog({ codes, email, onClose }: { codes: string[]; email: string; onClose: () => void }) {
  const [saved, setSaved] = useState(false);
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title="Your new backup codes"
      description="Each code signs you in once. They won't be shown again, so save them now."
      footer={
        <div className="flex justify-end">
          <StudioButton variant="primary" size="sm" disabled={!saved} onClick={onClose}>
            Done
          </StudioButton>
        </div>
      }
    >
      <BackupCodesSheet
        codes={codes}
        email={email}
        acknowledged={saved}
        onAcknowledgedChange={setSaved}
        tone="studio"
        idPrefix="studio-backup-codes"
      />
    </Modal>
  );
}

function RecentSignIns({ viewer, onSeeAll }: { viewer: SecurityViewer; onSeeAll: () => void }) {
  const logins = useMyLogins(viewer.id);
  const recent = logins.data?.results.slice(0, RECENT_LOGINS) ?? [];
  const more = (logins.data?.count ?? 0) > recent.length;

  return (
    <section aria-labelledby="my-security-logins" className="min-w-0">
      <div className="flex items-center justify-between gap-3">
        <h3 id="my-security-logins" className="text-[0.9375rem] font-[650] tracking-[-0.025em] text-studio-ink">
          Recent sign-ins
        </h3>
        {logins.data && recent.length > 0 ? (
          <StudioButton variant="ghost" size="xs" onClick={onSeeAll}>
            {more ? "See all" : "Details"}
          </StudioButton>
        ) : null}
      </div>
      {logins.isPending ? (
        <LoginHistorySkeleton rows={3} />
      ) : logins.isError ? (
        <div className="mt-3">
          <QueryErrorBanner title="Couldn't load your sign-ins" error={logins.error} onRetry={() => void logins.refetch()} />
        </div>
      ) : recent.length === 0 ? (
        <EmptyPanel icon={<LogIn className="h-5 w-5" />} title="No sign-ins recorded yet">
          Sign-ins from now on will appear here.
        </EmptyPanel>
      ) : (
        <LoginHistoryList events={recent} className="mt-1" />
      )}
      {recent.length > 0 ? (
        <p className="mt-2 text-caption text-studio-muted">Don&apos;t recognise a sign-in? Tell an Owner straight away.</p>
      ) : null}
    </section>
  );
}
