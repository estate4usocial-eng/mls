"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import { ConfirmDialog } from "@/components/ui/Dialogs";

type ConfirmOptions = {
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
};

type ConfirmState = ConfirmOptions & {
  resolve: (accepted: boolean) => void;
};

/**
 * Promise-based ConfirmDialog for Studio — same UX as ConfirmDialog, without
 * Polaris Modal. Use for destructive and live-impact actions.
 */
export function useStudioConfirm() {
  const [state, setState] = useState<ConfirmState | null>(null);
  const stateRef = useRef<ConfirmState | null>(null);

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      const next: ConfirmState = { ...options, resolve };
      stateRef.current = next;
      setState(next);
    });
  }, []);

  function settle(accepted: boolean) {
    const current = stateRef.current;
    stateRef.current = null;
    setState(null);
    current?.resolve(accepted);
  }

  const dialog = (
    <ConfirmDialog
      open={Boolean(state)}
      onClose={() => settle(false)}
      onConfirm={() => settle(true)}
      title={state?.title || "Please confirm"}
      confirmLabel={state?.confirmLabel || (state?.destructive ? "Confirm remove" : "Confirm")}
      cancelLabel={state?.cancelLabel || "Cancel"}
      tone={state?.destructive ? "danger" : "primary"}
    >
      {state?.message}
    </ConfirmDialog>
  );

  return { confirm, dialog };
}
