"use client";

import { useEffect, useState } from "react";
import { PropertyGridSkeleton } from "@/components/ui/States";
import { Switch } from "@/components/ui/Switch";
import { SettingsBody, SettingsFooter, SettingsSection } from "@/components/account/SettingsSection";
import { cn } from "@/lib/utils/cn";
import type { WatchedPanelProps } from "@/components/watched/types";
import { useUpdateAlertPrefs } from "@/lib/queries/watched";
import type { AlertPreferences } from "@/lib/api/watched";
import { disablePush, enablePush } from "@/lib/push/browser";

type AlertRow = { key: keyof AlertPreferences; label: string; hint?: string };

/*
 * Grouped like HouseSigma's notification menu (scope #5b). Every email row
 * maps to a preference the daily digest reads. `newListings` is still hidden
 * because nothing sends it. Browser push appears only when the backend has
 * VAPID keys, so the toggle is never a no-op.
 */
const NEW_LISTING_ROWS: AlertRow[] = [
  { key: "emailRecommend", label: "Recommended homes", hint: "New listings picked from what you browse and save" },
  { key: "emailWatchedProperty", label: "Similar to homes I've saved" },
  { key: "emailWatchedCommunity", label: "In communities I watch" },
  { key: "emailWatchedArea", label: "In areas I watch" },
];

const SAVED_HOME_ROWS: AlertRow[] = [
  { key: "priceChanges", label: "Price changes" },
  { key: "statusUpdates", label: "Status changes", hint: "Sold, de-listed or back on the market" },
];

/** Accepts the full watched-panel props or just `overview` (account settings). */
export function AlertsPanel({ overview }: Pick<WatchedPanelProps, "overview">) {
  // Optimistic: the mutation patches the shared overview cache, which is what
  // `overview` renders from, and rolls it back if the save fails.
  const update = useUpdateAlertPrefs();
  const prefs = overview?.alertPreferences ?? null;
  const error = update.isError ? update.error.message : null;
  const [pushKey, setPushKey] = useState<string | null>(null);
  const [pushError, setPushError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/push/vapid")
      .then((response) => response.json())
      .then((data: { enabled?: boolean; publicKey?: string }) => {
        if (!cancelled && data.enabled && data.publicKey) setPushKey(data.publicKey);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!prefs) return <PropertyGridSkeleton count={1} />;

  async function togglePush(value: boolean) {
    setPushError(null);
    update.mutate({ pushWatchedProperty: value });
    if (!pushKey) return;
    if (value) {
      const result = await enablePush(pushKey);
      if (!result.ok) {
        update.mutate({ pushWatchedProperty: false });
        setPushError(result.error || "Notifications could not be turned on.");
      }
    } else {
      await disablePush();
    }
  }

  function toggle(key: keyof AlertPreferences, value: boolean) {
    update.mutate({ [key]: value });
  }

  const emailOff = !prefs.emailEnabled;

  return (
    <SettingsSection
      id="email-notifications"
      title="Email notifications"
      description={<span id="alert-emailEnabled">One daily email with the updates you choose below.</span>}
      aside={
        <Switch
          checked={prefs.emailEnabled}
          onCheckedChange={(value) => toggle("emailEnabled", value)}
          aria-labelledby="alert-emailEnabled"
          disabled={update.isPending}
        />
      }
    >
      <SettingsBody className="space-y-6 pt-4">
        {error && (
          <p role="alert" className="text-caption text-negative">
            {error}
          </p>
        )}

        <fieldset
          disabled={emailOff}
          className={cn("space-y-6 transition-opacity", emailOff && "opacity-50")}
        >
          <AlertGroup title="New listings" rows={NEW_LISTING_ROWS} prefs={prefs} onToggle={toggle} pending={update.isPending || emailOff} />
          <AlertGroup title="Homes I've saved" rows={SAVED_HOME_ROWS} prefs={prefs} onToggle={toggle} pending={update.isPending || emailOff} />
        </fieldset>

        {pushKey && (
          <div>
            <GroupTitle>This browser</GroupTitle>
            <div className="mt-2 flex items-center justify-between gap-4 rounded-control border border-line px-4 py-3">
              <span id="alert-pushWatchedProperty" className="text-small text-ink">
                Push notifications
                <span className="block text-caption text-ink-muted">
                  Alerts on this device when homes you watch change.
                </span>
              </span>
              <Switch
                checked={prefs.pushWatchedProperty}
                onCheckedChange={(value) => void togglePush(value)}
                aria-labelledby="alert-pushWatchedProperty"
                disabled={update.isPending}
              />
            </div>
            {pushError && (
              <p role="alert" className="mt-2 text-caption text-negative">
                {pushError}
              </p>
            )}
          </div>
        )}
      </SettingsBody>

      <SettingsFooter
        status={
          emailOff
            ? "Email notifications are off. Turn them on to choose what's included."
            : "Sent to your account email. Saved-search alerts are set on each saved search."
        }
      />
    </SettingsSection>
  );
}

function GroupTitle({ children }: { children: string }) {
  return <h3 className="text-caption font-medium text-ink-muted">{children}</h3>;
}

function AlertGroup({
  title,
  rows,
  prefs,
  onToggle,
  pending,
}: {
  title: string;
  rows: AlertRow[];
  prefs: AlertPreferences;
  onToggle: (key: keyof AlertPreferences, value: boolean) => void;
  pending: boolean;
}) {
  return (
    <div>
      <GroupTitle>{title}</GroupTitle>
      <ul className="mt-2 divide-y divide-line rounded-control border border-line">
        {rows.map((row) => (
          <li key={row.key} className="flex items-center justify-between gap-4 px-4 py-3">
            <span id={`alert-${row.key}`} className="text-small text-ink">
              {row.label}
              {row.hint && <span className="block text-caption text-ink-muted">{row.hint}</span>}
            </span>
            <Switch
              checked={prefs[row.key]}
              onCheckedChange={(value) => onToggle(row.key, value)}
              aria-labelledby={`alert-${row.key}`}
              disabled={pending}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
