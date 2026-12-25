"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { OneTimeCodeInput } from "@/components/auth/OneTimeCodeInput";
import { useAuth } from "@/components/providers/AuthProvider";
import { StudioButton } from "@/components/studio/StudioButton";
import { Field } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { MFA_REQUIRED_MESSAGE, isMfaRequired, isMfaRequiredError } from "@/lib/auth/errorCodes";
import { isCompleteTotp } from "@/lib/auth/mfa";
import { confirmReauth } from "@/lib/queries/access";
import { fetchWithReauth, registerReauthPrompt } from "@/lib/studio/reauth";

/**
 * Studio-wide handling of the RBAC Phase 2 refusals.
 *
 * - **403 `reauth_required`** (a sensitive action without a fresh check): the
 *   Re-confirm dialog asks for a 6-digit code, swaps it for a re-auth token at
 *   `POST /api/studio/access/reauth`, and the waiting request is retried with
 *   `X-Reauth-Token` (lib/studio/reauth.ts holds the token in memory for its
 *   lifetime). Mutations built with `withReauth` and downloads made through
 *   `useReauthFetch()` both wait on this dialog.
 * - **403 `mfa_required`** (a session from before two-step verification): the
 *   sign-in dialog opens with "Sign in again with two-step verification to use
 *   the Studio." Any React Query request or `useReauthFetch()` call triggers it.
 *
 * Mounted once, in the Studio layout.
 */

interface ReauthContextValue {
  /** Opens the sign-in dialog for a session without two-step verification. */
  promptMfaSignIn: () => void;
}

const ReauthContext = createContext<ReauthContextValue | null>(null);

/** One prompt per burst: a page firing several queries at once opens the dialog once. */
const MFA_PROMPT_COOLDOWN_MS = 5_000;

export function ReauthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { openAuth, authDialog } = useAuth();
  const [asking, setAsking] = useState(false);
  const resolverRef = useRef<((token: string | null) => void) | null>(null);

  // The dialog is the page's re-auth prompt while the Studio is mounted.
  useEffect(() => {
    const unregister = registerReauthPrompt(
      () =>
        new Promise<string | null>((resolve) => {
          resolverRef.current = resolve;
          setAsking(true);
        }),
    );
    return () => {
      unregister();
      // Leaving the Studio cancels a question nobody can answer any more.
      resolverRef.current?.(null);
      resolverRef.current = null;
    };
  }, []);

  const settle = useCallback((token: string | null) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setAsking(false);
    resolve?.(token);
  }, []);

  const authOpen = useRef(authDialog.open);
  useEffect(() => {
    authOpen.current = authDialog.open;
  }, [authDialog.open]);
  const lastMfaPrompt = useRef(0);

  const promptMfaSignIn = useCallback(() => {
    if (authOpen.current) return;
    const now = Date.now();
    if (now - lastMfaPrompt.current < MFA_PROMPT_COOLDOWN_MS) return;
    lastMfaPrompt.current = now;
    // Any open re-confirm question can't succeed on this session.
    settle(null);
    openAuth("login", undefined, MFA_REQUIRED_MESSAGE);
  }, [openAuth, settle]);

  useEffect(() => {
    const unsubscribeQueries = queryClient.getQueryCache().subscribe((event) => {
      if (event.type === "updated" && event.action.type === "error" && isMfaRequiredError(event.action.error)) {
        promptMfaSignIn();
      }
    });
    const unsubscribeMutations = queryClient.getMutationCache().subscribe((event) => {
      if (event.type === "updated" && event.action.type === "error" && isMfaRequiredError(event.action.error)) {
        promptMfaSignIn();
      }
    });
    return () => {
      unsubscribeQueries();
      unsubscribeMutations();
    };
  }, [queryClient, promptMfaSignIn]);

  const value = useMemo(() => ({ promptMfaSignIn }), [promptMfaSignIn]);

  return (
    <ReauthContext.Provider value={value}>
      {children}
      <ReauthDialog open={asking} onConfirmed={(token) => settle(token)} onCancel={() => settle(null)} />
    </ReauthContext.Provider>
  );
}

/**
 * `fetch` for Studio calls that return a raw Response (CSV downloads): the
 * cached re-auth token rides along, a `reauth_required` refusal opens the
 * Re-confirm dialog and is retried once, and an `mfa_required` refusal opens
 * the sign-in dialog. Throws `ReauthCancelledError` if the person cancels.
 */
export function useReauthFetch(): (input: string, init?: RequestInit) => Promise<Response> {
  const context = useContext(ReauthContext);
  return useCallback(
    async (input: string, init?: RequestInit) => {
      const response = await fetchWithReauth(input, init);
      if (response.status === 403 && context) {
        const body: unknown = await response
          .clone()
          .json()
          .catch(() => null);
        if (isMfaRequired(response.status, body)) context.promptMfaSignIn();
      }
      return response;
    },
    [context],
  );
}

function ReauthDialog({
  open,
  onConfirmed,
  onCancel,
}: {
  open: boolean;
  onConfirmed: (token: string) => void;
  onCancel: () => void;
}) {
  const confirm = useMutation({ mutationFn: confirmReauth });
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  // A fresh field every time the dialog opens; compared during render so a
  // stale code or error never paints for a frame.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setCode("");
      setError(null);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (confirm.isPending) return;
    if (!isCompleteTotp(code)) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setError(null);
    try {
      onConfirmed(await confirm.mutateAsync(code));
    } catch (caught) {
      setCode("");
      setError(caught instanceof Error ? caught.message : "That code didn't work. Please try again.");
    }
  }

  const close = () => {
    if (!confirm.isPending) onCancel();
  };

  return (
    <Modal
      open={open}
      onClose={close}
      size="sm"
      title="Confirm it's you"
      description="This action needs a fresh check. Enter the 6-digit code from your authenticator app."
      footer={
        <div className="flex justify-end gap-3">
          <StudioButton variant="secondary" size="sm" onClick={close} disabled={confirm.isPending}>
            Cancel
          </StudioButton>
          <StudioButton type="submit" form="studio-reauth-form" variant="primary" size="sm" loading={confirm.isPending}>
            Confirm
          </StudioButton>
        </div>
      }
    >
      <form id="studio-reauth-form" onSubmit={submit} noValidate className="space-y-2">
        <Field label="6-digit code" htmlFor="studio-reauth-code" error={error}>
          <OneTimeCodeInput
            id="studio-reauth-code"
            value={code}
            onValueChange={(next) => {
              setCode(next);
              if (error) setError(null);
            }}
            invalid={Boolean(error)}
            describedBy={error ? "studio-reauth-code-error" : undefined}
            disabled={confirm.isPending}
            autoFocus
          />
        </Field>
        <p className="text-caption text-studio-muted">You won&apos;t be asked again for the next few minutes.</p>
      </form>
    </Modal>
  );
}
