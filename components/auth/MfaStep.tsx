"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
import { BackupCodesSheet } from "@/components/auth/BackupCodesSheet";
import { OneTimeCodeInput } from "@/components/auth/OneTimeCodeInput";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/States";
import { formatSecret, isCompleteTotp, isValidBackupCode, qrSvgDataUri } from "@/lib/auth/mfa";
import { mfaEnrollConfirmRequest, mfaEnrollStartRequest, mfaVerifyRequest } from "@/lib/queries/auth";
import { HttpError, NETWORK_ERROR_STATUS } from "@/lib/queries/fetcher";
import { qk } from "@/lib/queries/keys";
import { toast } from "@/lib/ui/toast";
import type { AuthUser } from "@/lib/types/domain";

/**
 * The second sign-in step for Studio staff (RBAC Phase 2), shown inside the
 * AuthModal once the password / Google / Facebook step answered with a
 * two-step verification challenge.
 *
 *  - Not enrolled: scan a QR code (or type the key), confirm with the first
 *    6-digit code, then save the ten backup codes, shown once.
 *  - Enrolled: a 6-digit code, or a one-time backup code.
 *
 * Every error shown is the backend's own `detail` (wrong code, too many
 * attempts, an expired sign-in), passed through by the route handlers.
 */

export type MfaStage = "enroll" | "verify" | "codes";

export interface MfaFlow {
  /** The challenge token; null after a Facebook redirect, where it waits in a cookie. */
  token: string | null;
  enrolled: boolean;
  /** Masked address from the backend, for display; may be blank. */
  email: string;
  stage: MfaStage;
  /** Set once enrolment is confirmed: the codes to show and the signed-in user. */
  codes: string[];
  user: AuthUser | null;
  accountRestored: boolean;
}

export function newMfaFlow(challenge: { token: string | null; enrolled: boolean; email?: string }): MfaFlow {
  return {
    token: challenge.token,
    enrolled: challenge.enrolled,
    email: challenge.email ?? "",
    stage: challenge.enrolled ? "verify" : "enroll",
    codes: [],
    user: null,
    accountRestored: false,
  };
}

/** Title and description of the dialog for each stage. */
export function mfaDialogCopy(stage: MfaStage): { title: string; description: string } {
  if (stage === "enroll") {
    return {
      title: "Set up two-step verification",
      description: "Studio accounts need a code from an authenticator app as well as a password.",
    };
  }
  if (stage === "codes") {
    return {
      title: "Save your backup codes",
      description: "If you lose your phone, each of these codes signs you in once. They won't be shown again.",
    };
  }
  return {
    title: "Two-step verification",
    description: "Enter the 6-digit code from your authenticator app to finish signing in.",
  };
}

function errorText(error: unknown, fallback: string): string {
  if (error instanceof HttpError) {
    return error.status === NETWORK_ERROR_STATUS ? "Network error. Please try again." : error.message || fallback;
  }
  return fallback;
}

/** The challenge is gone (expired or never parked): only a fresh sign-in helps. */
function challengeExpired(error: unknown): boolean {
  if (!(error instanceof HttpError)) return false;
  const code = (error.payload as { code?: unknown } | null)?.code;
  return code === "mfa_token_missing" || code === "mfa_token_expired" || code === "mfa_token_invalid";
}

export function MfaStep({
  flow,
  onFlowChange,
  onFinish,
  onBack,
}: {
  flow: MfaFlow;
  onFlowChange: (next: MfaFlow) => void;
  /** Signed in: adopt the user and close the dialog. */
  onFinish: (user: AuthUser | null, accountRestored: boolean) => void;
  /** Back to the sign-in form (a fresh challenge). */
  onBack: () => void;
}) {
  if (flow.stage === "codes") {
    return <SaveCodes flow={flow} onFinish={onFinish} />;
  }
  if (flow.stage === "enroll") {
    return <Enroll flow={flow} onFlowChange={onFlowChange} onFinish={onFinish} onBack={onBack} />;
  }
  return <Verify flow={flow} onFinish={onFinish} onBack={onBack} />;
}

/* ------------------------------------------------------------------- Enrol */

function Enroll({
  flow,
  onFlowChange,
  onFinish,
  onBack,
}: {
  flow: MfaFlow;
  onFlowChange: (next: MfaFlow) => void;
  onFinish: (user: AuthUser | null, accountRestored: boolean) => void;
  onBack: () => void;
}) {
  // A POST behind a query so the secret is fetched once per challenge: no
  // refetch on focus or remount, which would replace the device mid-scan.
  const enrollment = useQuery({
    queryKey: qk.auth.mfaEnroll(flow.token ?? "parked"),
    queryFn: () => mfaEnrollStartRequest({ mfaToken: flow.token }),
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const confirm = useMutation({ mutationFn: mfaEnrollConfirmRequest });
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isCompleteTotp(code)) {
      setError("Enter the 6-digit code your authenticator app shows.");
      return;
    }
    setError(null);
    try {
      const data = await confirm.mutateAsync({ mfaToken: flow.token, code });
      const codes = data?.backup_codes ?? [];
      const user = data?.user ?? null;
      const accountRestored = Boolean(data?.accountRestored);
      // The session has started. Without codes to show there is nothing left to do.
      if (codes.length === 0) {
        onFinish(user, accountRestored);
        return;
      }
      onFlowChange({ ...flow, stage: "codes", codes, user, accountRestored });
    } catch (caught) {
      setCode("");
      setError(errorText(caught, "That code didn't work. Please try again."));
    }
  }

  async function copySecret(secret: string) {
    try {
      await navigator.clipboard.writeText(secret.replace(/\s+/g, ""));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  if (enrollment.isPending) {
    return (
      <div role="status" aria-label="Preparing your QR code" className="space-y-4">
        <Skeleton className="mx-auto h-44 w-44 rounded-control" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-11 w-full" />
      </div>
    );
  }

  if (enrollment.isError) {
    const expired = challengeExpired(enrollment.error);
    return (
      <div className="space-y-4">
        <ErrorNote>{errorText(enrollment.error, "Couldn't start setting up two-step verification.")}</ErrorNote>
        {expired ? (
          <Button variant="primary" block onClick={onBack}>
            Sign in again
          </Button>
        ) : (
          <Button variant="primary" block onClick={() => void enrollment.refetch()} loading={enrollment.isFetching}>
            Try again
          </Button>
        )}
        {!expired ? <BackLink onBack={onBack} /> : null}
      </div>
    );
  }

  const { secret, qr_svg: qrSvg } = enrollment.data;
  const qr = qrSvgDataUri(qrSvg);

  return (
    <div className="space-y-5">
      <ol className="space-y-4 text-small text-ink">
        <li>
          <StepLabel number={1}>Install an authenticator app</StepLabel>
          <p className="mt-1 pl-7 text-caption text-ink-muted">
            Google Authenticator, Microsoft Authenticator, 1Password, or any app with time-based codes.
          </p>
        </li>
        <li>
          <StepLabel number={2}>Scan this QR code with the app</StepLabel>
          <div className="mt-3 flex flex-col items-center gap-3 pl-7">
            {qr ? (
              // A data-URI <img>: the backend's SVG is shown as a picture and can't run anything.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qr}
                alt="QR code for your authenticator app"
                width={176}
                height={176}
                className="h-44 w-44 rounded-control border border-line bg-white p-2"
              />
            ) : (
              <p className="text-caption text-ink-muted">The QR code couldn&apos;t be shown. Enter the key below instead.</p>
            )}
            <div className="w-full text-center">
              <p className="text-caption text-ink-muted">Can&apos;t scan it? Enter this key in the app:</p>
              <div className="mt-1.5 flex items-center justify-center gap-2">
                <code className="select-all rounded-control bg-surface-alt px-2.5 py-1 font-mono text-caption tracking-[0.08em] text-ink">
                  {formatSecret(secret)}
                </code>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void copySecret(secret)}
                  aria-label={copied ? "Key copied" : "Copy key"}
                >
                  {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
                </Button>
              </div>
            </div>
          </div>
        </li>
        <li>
          <StepLabel number={3}>Enter the 6-digit code the app shows</StepLabel>
        </li>
      </ol>

      <form onSubmit={submit} className="space-y-4" noValidate>
        {error ? <ErrorNote>{error}</ErrorNote> : null}
        <Field label="6-digit code" htmlFor="mfa-enroll-code">
          <OneTimeCodeInput
            id="mfa-enroll-code"
            value={code}
            onValueChange={(next) => {
              setCode(next);
              if (error) setError(null);
            }}
            invalid={Boolean(error)}
            disabled={confirm.isPending}
          />
        </Field>
        <Button type="submit" variant="primary" block loading={confirm.isPending}>
          Verify and continue
        </Button>
      </form>
      <BackLink onBack={onBack} />
    </div>
  );
}

/* -------------------------------------------------------------- Save codes */

function SaveCodes({ flow, onFinish }: { flow: MfaFlow; onFinish: (user: AuthUser | null, accountRestored: boolean) => void }) {
  const [saved, setSaved] = useState(false);
  return (
    <div className="space-y-5">
      <div className="rounded-control border border-positive/30 bg-positive-soft px-4 py-3">
        <p className="text-small text-positive">Two-step verification is on.</p>
      </div>
      <BackupCodesSheet
        codes={flow.codes}
        email={flow.user?.email || flow.email || undefined}
        acknowledged={saved}
        onAcknowledgedChange={setSaved}
        idPrefix="mfa-backup"
      />
      <Button variant="primary" block disabled={!saved} onClick={() => onFinish(flow.user, flow.accountRestored)}>
        Continue
      </Button>
    </div>
  );
}

/* ------------------------------------------------------------------ Verify */

function Verify({
  flow,
  onFinish,
  onBack,
}: {
  flow: MfaFlow;
  onFinish: (user: AuthUser | null, accountRestored: boolean) => void;
  onBack: () => void;
}) {
  const verify = useMutation({ mutationFn: mfaVerifyRequest });
  const [useBackup, setUseBackup] = useState(false);
  const [code, setCode] = useState("");
  const [backupCode, setBackupCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (useBackup ? !isValidBackupCode(backupCode) : !isCompleteTotp(code)) {
      setError(useBackup ? "Backup codes look like abcd-1234." : "Enter the 6-digit code from your authenticator app.");
      return;
    }
    setError(null);
    try {
      const data = await verify.mutateAsync(
        useBackup ? { mfaToken: flow.token, backupCode } : { mfaToken: flow.token, code },
      );
      const remaining = data?.backupCodesRemaining;
      if (useBackup && typeof remaining === "number" && remaining <= 3) {
        toast.warning(
          remaining === 0 ? "That was your last backup code." : `${remaining} backup code${remaining === 1 ? "" : "s"} left.`,
          "Make a new set in Studio → Security.",
        );
      }
      onFinish(data?.user ?? null, Boolean(data?.accountRestored));
    } catch (caught) {
      setCode("");
      setBackupCode("");
      setExpired(challengeExpired(caught));
      setError(errorText(caught, "That code didn't work. Please try again."));
    }
  }

  function toggle() {
    setUseBackup((value) => !value);
    setError(null);
  }

  return (
    <div className="space-y-5">
      {flow.email ? (
        <p className="text-small text-ink-muted">
          Signing in as <span className="font-medium text-ink">{flow.email}</span>
        </p>
      ) : null}
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error ? <ErrorNote>{error}</ErrorNote> : null}
        {useBackup ? (
          <Field label="Backup code" htmlFor="mfa-backup-code" hint="One of the codes you saved when you set up two-step verification.">
            <OneTimeCodeInput
              key="backup"
              id="mfa-backup-code"
              kind="backup"
              value={backupCode}
              onValueChange={(next) => {
                setBackupCode(next);
                if (error) setError(null);
              }}
              invalid={Boolean(error)}
              disabled={verify.isPending}
              autoFocus
            />
          </Field>
        ) : (
          <Field label="6-digit code" htmlFor="mfa-verify-code">
            <OneTimeCodeInput
              key="totp"
              id="mfa-verify-code"
              value={code}
              onValueChange={(next) => {
                setCode(next);
                if (error) setError(null);
              }}
              invalid={Boolean(error)}
              disabled={verify.isPending}
              autoFocus
            />
          </Field>
        )}
        {expired ? (
          <Button type="button" variant="primary" block onClick={onBack}>
            Sign in again
          </Button>
        ) : (
          <Button type="submit" variant="primary" block loading={verify.isPending}>
            Verify
          </Button>
        )}
      </form>
      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={toggle}
          className="text-caption font-semibold text-navy underline underline-offset-2 hover:text-gold"
        >
          {useBackup ? "Use your authenticator app instead" : "Use a backup code"}
        </button>
        <BackLink onBack={onBack} />
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- Pieces */

function StepLabel({ number, children }: { number: number; children: ReactNode }) {
  return (
    <p className="flex items-center gap-2 font-medium">
      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-navy text-[11px] font-semibold text-white" aria-hidden>
        {number}
      </span>
      {children}
    </p>
  );
}

function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="rounded-control border border-negative/30 bg-negative-soft px-4 py-3">
      <p className="text-small text-negative">{children}</p>
    </div>
  );
}

function BackLink({ onBack }: { onBack: () => void }) {
  return (
    <button
      type="button"
      onClick={onBack}
      className="block w-full text-center text-caption font-semibold text-ink-muted underline underline-offset-2 hover:text-navy"
    >
      Back to sign in
    </button>
  );
}
