"use client";

import { Toaster } from "sonner";

/**
 * Site-wide toast host (Sonner). Mount once in the root layout.
 * Theme tokens match HomeAtlas navy / surface / status colors.
 */
export function AppToaster() {
  return (
    <Toaster
      position="top-right"
      richColors
      closeButton
      expand
      duration={4500}
      toastOptions={{
        classNames: {
          toast:
            "rounded-control border border-line bg-surface text-ink shadow-pop font-sans",
          title: "text-small font-semibold text-ink",
          description: "text-caption text-ink-muted",
          actionButton: "bg-navy text-white text-caption font-medium",
          cancelButton: "bg-surface-alt text-ink-muted text-caption",
          closeButton: "border-line bg-surface text-ink-muted",
          error: "border-negative/25 bg-negative-soft",
          success: "border-positive/25 bg-positive-soft",
          warning: "border-gold/40 bg-gold-soft",
          info: "border-navy/20 bg-navy-tint",
        },
      }}
    />
  );
}
