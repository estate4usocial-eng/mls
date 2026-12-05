"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { toast as sonner } from "sonner";
import { ConfirmDialog } from "@/components/ui/Dialogs";

type ToastOptions = {
  /** Render as an error toast. */
  error?: boolean;
  /** Milliseconds before auto-dismiss. */
  duration?: number;
  /** Optional inline action (e.g. Undo). */
  action?: { content: string; onAction: () => void };
};

type ConfirmOptions = {
  title: string;
  message: string;
  destructive?: boolean;
  confirmLabel?: string;
};

type ConfirmState = Required<Pick<ConfirmOptions, "title" | "message" | "destructive">> & {
  confirmLabel?: string;
  resolve: (accepted: boolean) => void;
};

type StudioFeedbackContextValue = {
  toast: (content: string, options?: ToastOptions) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
};

const StudioFeedbackContext = createContext<StudioFeedbackContextValue | null>(null);

/**
 * Studio feedback: toasts go through the app-wide Sonner host (mounted once in
 * the root layout via AppToaster), and confirms share the ConfirmDialog chrome
 * so every Studio overlay looks the same.
 */
export function StudioFeedbackProvider({ children }: { children: ReactNode }) {
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const confirmRef = useRef<ConfirmState | null>(null);

  const toast = useCallback((content: string, options?: ToastOptions) => {
    const show = options?.error ? sonner.error : sonner.success;
    show(content, {
      duration: options?.duration ?? (options?.error ? 6000 : 3500),
      action: options?.action
        ? { label: options.action.content, onClick: options.action.onAction }
        : undefined,
    });
  }, []);

  const confirm = useCallback(
    ({ title, message, destructive = false, confirmLabel }: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        const next = { title, message, destructive, confirmLabel, resolve };
        confirmRef.current = next;
        setConfirmState(next);
      }),
    [],
  );

  const feedback = useMemo(() => ({ toast, confirm }), [toast, confirm]);

  function settleConfirm(accepted: boolean) {
    const current = confirmRef.current;
    confirmRef.current = null;
    setConfirmState(null);
    current?.resolve(accepted);
  }

  return (
    <StudioFeedbackContext.Provider value={feedback}>
      {children}
      <ConfirmDialog
        open={Boolean(confirmState)}
        onClose={() => settleConfirm(false)}
        onConfirm={() => settleConfirm(true)}
        title={confirmState?.title || "Please confirm"}
        confirmLabel={confirmState?.confirmLabel || (confirmState?.destructive ? "Confirm remove" : "Confirm")}
        tone={confirmState?.destructive ? "danger" : "primary"}
      >
        {confirmState?.message}
      </ConfirmDialog>
    </StudioFeedbackContext.Provider>
  );
}

export function useStudioFeedback() {
  const context = useContext(StudioFeedbackContext);
  if (!context) {
    throw new Error("useStudioFeedback must be used inside StudioFeedbackProvider.");
  }
  return context;
}
