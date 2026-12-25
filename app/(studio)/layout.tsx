import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { LazyAuthModals } from "@/components/auth/LazyAuthModals";
import { ReauthProvider } from "@/components/studio/ReauthProvider";
import { StudioAccessProvider } from "@/components/studio/StudioAccessProvider";
import { StudioFeedbackProvider } from "@/components/studio/StudioFeedbackProvider";
import { StudioShell } from "@/components/studio/StudioShell";
import { studioRoleName } from "@/lib/auth/permissions";
import { AUTH_ERROR_PARAM } from "@/lib/auth/redirect-errors";
import { requireStudioAccess, sessionExpiredThisRequest } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: { default: "Admin console", template: "%s · Admin" },
  // Private by permission, but a stray crawl should never surface it either.
  robots: { index: false, follow: false, nocache: true },
};

/**
 * The Studio shell — and the page-level half of its access control.
 *
 * `requireStudioAccess()` runs on the SERVER before any child renders, so an
 * unauthorized visitor never receives the markup at all. A 404 (not a redirect
 * or a 403) means the route reveals nothing about its own existence.
 *
 * The `/api/studio/*` routes repeat this check independently. Neither guard
 * relies on the other, and neither relies on anything the browser tells us.
 *
 * One exception to the 404: a staff session that just hit its absolute
 * lifetime (RBAC Phase 2) is sent to the home page to sign in again, where
 * the sign-in dialog says why. Only a browser whose own Studio session ended
 * this moment carries that signal, so the area is still not advertised.
 *
 * ReauthProvider handles the Phase 2 refusals for every Studio screen (the
 * Re-confirm dialog for sensitive actions, the sign-in dialog for sessions
 * without two-step verification); LazyAuthModals provides that sign-in dialog.
 */
export default async function StudioLayout({ children }: { children: ReactNode }) {
  // Entry needs `canUseStudio`: at least one Studio permission, not suspended.
  const session = await requireStudioAccess();
  if (!session) {
    if (await sessionExpiredThisRequest()) redirect(`/?${AUTH_ERROR_PARAM}=session_expired`);
    notFound();
  }
  const { user } = session;

  // What client screens check with useCan() to show or hide actions.
  const access = { permissions: user.permissions, isOwner: user.isOwner, isSuspended: user.isSuspended };

  return (
    <StudioFeedbackProvider>
      <StudioAccessProvider access={access}>
        <ReauthProvider>
          <StudioShell
            access={access}
            roleName={studioRoleName(user)}
            email={user.email}
          >
            {children}
          </StudioShell>
          <LazyAuthModals />
        </ReauthProvider>
      </StudioAccessProvider>
    </StudioFeedbackProvider>
  );
}
