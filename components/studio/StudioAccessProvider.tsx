"use client";

import { createContext, useContext, type ReactNode } from "react";
import { can, type PermissionCode, type PermissionSubject } from "@/lib/auth/permissions";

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
