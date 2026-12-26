"use client";

import { createContext, useContext, type ReactNode } from "react";
import { can, type ModuleKey, type PermissionCode, type PermissionSubject } from "@/lib/auth/permissions";
import { moduleGates, type ModuleGates } from "@/lib/studio/actionGates";
import { Banner } from "@/components/studio/ui/Banner";

/**
 * The signed-in Studio member's permissions as the server resolved them for
 * this render. Client screens read them with `useCan()` instead of waiting for
 * `/api/auth/me`, so the right buttons show on the first paint.
 */

const StudioAccessContext = createContext<PermissionSubject | null>(null);

export function StudioAccessProvider({ access, children }: { access: PermissionSubject; children: ReactNode }) {
  return <StudioAccessContext.Provider value={access}>{children}</StudioAccessContext.Provider>;
}

/** True when the viewer holds `code` (owners hold all). UX only; the backend decides. */
export function useCan(code: PermissionCode): boolean {
  return can(useContext(StudioAccessContext), code);
}

/** The viewer as the server resolved them, for the pure helpers in lib/studio/actionGates. */
export function useStudioAccess(): PermissionSubject | null {
  return useContext(StudioAccessContext);
}

/** Every action of one module for the viewer, plus `readOnly` when they can only look. */
export function useModuleGates(module: ModuleKey): ModuleGates {
  return moduleGates(useContext(StudioAccessContext), module);
}

/** Shown above a screen the viewer can see but not change. */
export function ViewOnlyBanner({ children }: { children?: ReactNode }) {
  return (
    <Banner tone="info" title="View only">
      {children ?? "You can look at this screen, but your role can't change it."}
    </Banner>
  );
}
