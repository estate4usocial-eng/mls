"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, LogIn, ShieldCheck } from "lucide-react";
import { StudioButton } from "@/components/studio/StudioButton";
import { StatusBadge } from "@/components/studio/ui";
import { formatDateTime, timeAgo } from "@/components/studio/users/format";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/States";
import { useMyLogins, useStaffLogins } from "@/lib/queries/access";
import {
  describeUserAgent,
  loginMethodLabel,
  loginOutcomeLabel,
  loginOutcomeTone,
  type LoginEvent,
} from "@/lib/studio/access";
import { cn } from "@/lib/utils/cn";
import { formatNumber } from "@/lib/utils/format";
import { EmptyPanel, QueryErrorBanner } from "./shared";

/**
 * Sign-in history (RBAC Phase 2): the backend writes a row for every staff
 * sign-in attempt (password, Google, Facebook, the two-step code), with the
 * outcome, the address and the browser. Shown for the viewer in "My security"
 * and, for people with team.view or audit.view, per member on the Team page.
 */

export function LoginHistorySkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading sign-ins" className="divide-y divide-studio-line-soft">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex items-center gap-3 py-3">
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-56" />
          </div>
          <Skeleton className="h-6 w-20" />
        </div>
      ))}
    </div>
  );
}

/** Rows of sign-in events, newest first, as the backend sends them. */
export function LoginHistoryList({ events, className }: { events: LoginEvent[]; className?: string }) {
  const now = new Date();
  return (
    <ul className={cn("divide-y divide-studio-line-soft", className)}>
      {events.map((event) => (
        <li key={event.id} className="flex flex-wrap items-start gap-x-3 gap-y-1 py-3">
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-small font-semibold text-studio-ink">
              <span title={event.user_agent || undefined}>{describeUserAgent(event.user_agent)}</span>
              {event.mfa ? (
                <span className="inline-flex items-center gap-1 text-caption font-medium text-studio-success">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                  Two-step
                </span>
              ) : null}
            </p>
            <p className="mt-0.5 truncate text-caption text-studio-muted">
              {loginMethodLabel(event.method)}
              {event.ip ? ` · ${event.ip}` : ""}
              {event.email ? ` · ${event.email}` : ""}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <StatusBadge tone={loginOutcomeTone(event.outcome)}>{loginOutcomeLabel(event.outcome)}</StatusBadge>
            <time
              className="whitespace-nowrap text-caption text-studio-subtle"
              dateTime={event.created_at}
              title={formatDateTime(event.created_at)}
            >
              {timeAgo(event.created_at, now)}
            </time>
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * Every sign-in, 50 a page. `member` null = the viewer's own history
 * (`me/logins/`); otherwise that member's (`staff/<id>/logins/`).
 */
export function LoginHistoryDialog({
  viewerId,
  member,
  onClose,
}: {
  viewerId: number;
  member: { id: number; name: string } | null;
  onClose: () => void;
}) {
  const [page, setPage] = useState(1);
  const mine = useMyLogins(viewerId, page, member === null);
  const theirs = useStaffLogins(viewerId, member?.id ?? null, page);
  // Only one of the two runs: the member query is idle without a member.
  const query = member ? theirs : mine;
  const data = query.data;

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={member ? `Sign-in history · ${member.name}` : "Your sign-in history"}
      description="Every sign-in attempt, newest first, with the address and browser it came from."
      footer={
        data && data.pages > 1 ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-caption text-studio-muted">
              Page <span className="font-semibold tabular-nums text-studio-ink">{data.page}</span> of{" "}
              <span className="font-semibold tabular-nums text-studio-ink">{data.pages}</span> · {formatNumber(data.count)}{" "}
              {data.count === 1 ? "sign-in" : "sign-ins"}
            </p>
            <div className="ml-auto flex items-center gap-2">
              <StudioButton
                variant="secondary"
                size="xs"
                disabled={data.page <= 1 || query.isFetching}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden />
                Newer
              </StudioButton>
              <StudioButton
                variant="secondary"
                size="xs"
                disabled={data.page >= data.pages || query.isFetching}
                onClick={() => setPage((current) => current + 1)}
              >
                Older
                <ChevronRight className="h-3.5 w-3.5" aria-hidden />
              </StudioButton>
            </div>
          </div>
        ) : undefined
      }
    >
      {query.isError ? (
        <QueryErrorBanner title="Couldn't load sign-ins" error={query.error} onRetry={() => void query.refetch()} />
      ) : !data ? (
        <LoginHistorySkeleton rows={6} />
      ) : data.results.length === 0 ? (
        <EmptyPanel icon={<LogIn className="h-5 w-5" />} title="No sign-ins yet">
          {member ? "Their sign-ins will appear here." : "Your sign-ins will appear here."}
        </EmptyPanel>
      ) : (
        <LoginHistoryList
          events={data.results}
          className={cn("-my-3", query.isPlaceholderData && "opacity-60 transition-opacity")}
        />
      )}
    </Modal>
  );
}
