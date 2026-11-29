"use client";

import {
  AppProvider,
  Frame,
  Modal,
  Toast,
  type ToastProps,
} from "@shopify/polaris";
import enTranslations from "@shopify/polaris/locales/en.json";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

type ConfirmState = {
  title: string;
  message: string;
  destructive: boolean;
  resolve: (accepted: boolean) => void;
};

type StudioFeedbackContextValue = {
  toast: (content: string, options?: Partial<ToastProps>) => void;
  confirm: (options: {
    title: string;
    message: string;
    destructive?: boolean;
  }) => Promise<boolean>;
};

const StudioFeedbackContext = createContext<StudioFeedbackContextValue | null>(null);

export function StudioPolarisProvider({ children }: { children: ReactNode }) {
  const [toastProps, setToastProps] = useState<ToastProps | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const confirmRef = useRef<ConfirmState | null>(null);

  const toast = useCallback((content: string, options?: Partial<ToastProps>) => {
    setToastProps({
      content,
      duration: options?.duration ?? 3500,
      error: Boolean(options?.error),
      action: options?.action,
      onDismiss: () => setToastProps(null),
    });
  }, []);

  const confirm = useCallback(
    ({
      title,
      message,
      destructive = false,
    }: {
      title: string;
      message: string;
      destructive?: boolean;
    }) =>
      new Promise<boolean>((resolve) => {
        const next = { title, message, destructive, resolve };
        confirmRef.current = next;
        setConfirmState(next);
      }),
    [],
  );

  const feedback = useMemo(
    () => ({
      toast,
      confirm,
    }),
    [toast, confirm],
  );

  function settleConfirm(accepted: boolean) {
    const current = confirmRef.current;
    confirmRef.current = null;
    setConfirmState(null);
    current?.resolve(accepted);
  }

  return (
    <AppProvider i18n={enTranslations}>
      <StudioFeedbackContext.Provider value={feedback}>
        <div className="studio-polaris-root h-full min-h-0">
          <Frame>
            {children}
            {toastProps ? <Toast {...toastProps} /> : null}
            <Modal
              open={Boolean(confirmState)}
              title={confirmState?.title || "Please confirm"}
              onClose={() => settleConfirm(false)}
              primaryAction={{
                content: confirmState?.destructive ? "Confirm remove" : "Confirm",
                destructive: confirmState?.destructive,
                onAction: () => settleConfirm(true),
              }}
              secondaryActions={[
                {
                  content: "Cancel",
                  onAction: () => settleConfirm(false),
                },
              ]}
            >
              <Modal.Section>
                <p>{confirmState?.message}</p>
              </Modal.Section>
            </Modal>
          </Frame>
        </div>
      </StudioFeedbackContext.Provider>
    </AppProvider>
  );
}

export function useStudioFeedback() {
  const context = useContext(StudioFeedbackContext);
  if (!context) {
    throw new Error("useStudioFeedback must be used inside StudioPolarisProvider.");
  }
  return context;
}
