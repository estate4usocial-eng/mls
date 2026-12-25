"use client";

import { ExportCsvButton } from "@/components/studio/ExportCsvButton";

/**
 * Downloads the Studio user list as CSV with the list's current filters.
 *
 * Exports need `customers.export` and step-up re-authentication (RBAC Phase
 * 2): ExportCsvButton fetches the file through `useReauthFetch`, which sends
 * the cached re-auth token and, on `reauth_required`, asks for a code and
 * retries. Cancelling that dialog just stops, without an error.
 */
export function ExportUsersButton({ href, filtered }: { href: string; filtered: boolean }) {
  return (
    <ExportCsvButton
      href={href}
      subject="users"
      size="sm"
      title={filtered ? "Download the users matching these filters as a CSV file" : "Download all users as a CSV file"}
    />
  );
}
