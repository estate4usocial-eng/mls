"use client";

import type { ReactNode } from "react";
import { SideSheet } from "@/components/ui/SideSheet";
import { StudioButton } from "@/components/studio/StudioButton";

/**
 * @deprecated Prefer `FormDialog` from `@/components/ui/Dialogs` for Studio
 * create/edit. Kept only if a legacy caller still imports it.
 */
export function StudioQuickEditDrawer({
  open,
  onClose,
  title,
  description,
  children,
  primaryLabel = "Save",
  onPrimary,
  primaryLoading = false,
  primaryDisabled = false,
  secondaryLabel,
  onSecondary,
  secondaryDisabled = false,
  secondaryTone = "ghost",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  primaryLabel?: string;
  onPrimary?: () => void;
  primaryLoading?: boolean;
  primaryDisabled?: boolean;
  secondaryLabel?: string;
  onSecondary?: () => void;
  secondaryDisabled?: boolean;
  secondaryTone?: "ghost" | "danger";
}) {
  return (
    <SideSheet
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {secondaryLabel && onSecondary ? (
            <StudioButton
              type="button"
              variant={secondaryTone === "danger" ? "danger" : "ghost"}
              size="sm"
              disabled={secondaryDisabled || primaryLoading}
              onClick={onSecondary}
            >
              {secondaryLabel}
            </StudioButton>
          ) : null}
          <StudioButton type="button" variant="ghost" size="sm" disabled={primaryLoading} onClick={onClose}>
            Cancel
          </StudioButton>
          {onPrimary ? (
            <StudioButton
              type="button"
              variant="primary"
              size="sm"
              loading={primaryLoading}
              disabled={primaryDisabled}
              onClick={onPrimary}
            >
              {primaryLabel}
            </StudioButton>
          ) : null}
        </div>
      }
    >
      <div className="space-y-4">{children}</div>
    </SideSheet>
  );
}
