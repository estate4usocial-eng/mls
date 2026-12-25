import { Skeleton } from "@/components/ui/States";

/**
 * Loading placeholders for the Security screens, shaped like the real layouts
 * so nothing jumps when the content arrives. The `*Body` pieces are used by the
 * screens while their data loads; the full versions (header + tabs + body) by
 * the routes' `loading.tsx`.
 */

const card = "rounded-studio-card border border-studio-line bg-white shadow-studio";

function Status({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="status" aria-label={label} aria-busy="true">
      {children}
      <span className="sr-only">{label}…</span>
    </div>
  );
}

function HeaderAndTabs({ action = false }: { action?: boolean }) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-2.5 w-16" />
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        {action ? <Skeleton className="h-9 w-32" /> : null}
      </div>
      <div className="flex gap-4 border-b border-studio-line pb-3">
        {["w-16", "w-12", "w-36", "w-20"].map((width) => (
          <Skeleton key={width} className={`h-4 ${width}`} />
        ))}
      </div>
    </div>
  );
}

export function OverviewBody() {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className={`${card} space-y-3 p-[18px]`}>
            <Skeleton className="h-2.5 w-24" />
            <Skeleton className="h-7 w-14" />
            <Skeleton className="h-3 w-40 max-w-full" />
          </div>
        ))}
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className={`${card} space-y-4 p-6`}>
          <Skeleton className="h-5 w-40" />
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="flex items-center gap-3">
              <Skeleton className="h-7 w-7 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-2/3" />
                <Skeleton className="h-3 w-1/3" />
              </div>
              <Skeleton className="h-5 w-16" />
            </div>
          ))}
        </div>
        <div className="space-y-5">
          <div className={`${card} space-y-3 p-6`}>
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
          <div className={`${card} space-y-3 p-6`}>
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function TeamRowsBody({ rows = 5 }: { rows?: number }) {
  return (
    <div className="divide-y divide-studio-line-soft">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex items-center gap-4 px-4 py-4">
          <Skeleton className="h-9 w-9 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-56 max-w-full" />
          </div>
          <Skeleton className="hidden h-6 w-20 md:block" />
          <Skeleton className="hidden h-6 w-16 md:block" />
          <Skeleton className="hidden h-6 w-24 md:block" />
          <Skeleton className="hidden h-4 w-20 lg:block" />
          <Skeleton className="h-8 w-8" />
        </div>
      ))}
    </div>
  );
}

export function RolesBody() {
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <div className={`${card} space-y-2 p-2`}>
        {Array.from({ length: 7 }).map((_, index) => (
          <div key={index} className="space-y-2 rounded-lg px-3 py-3">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-44 max-w-full" />
          </div>
        ))}
      </div>
      <div className={`${card} space-y-4 p-6`}>
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-4 w-80 max-w-full" />
        <div className="grid gap-3 md:grid-cols-2">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="space-y-3 rounded-[10px] border border-studio-line p-4">
              <Skeleton className="h-4 w-28" />
              <div className="flex flex-wrap gap-2">
                {Array.from({ length: 4 }).map((__, chip) => (
                  <Skeleton key={chip} className="h-8 w-20" />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AuditRowsBody({ rows = 8 }: { rows?: number }) {
  return (
    <div className="divide-y divide-studio-line-soft">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex items-center gap-4 px-4 py-3.5">
          <Skeleton className="h-7 w-7 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-3/5" />
            <Skeleton className="h-3 w-2/5" />
          </div>
          <Skeleton className="h-6 w-16" />
          <Skeleton className="hidden h-3 w-16 sm:block" />
        </div>
      ))}
    </div>
  );
}

function ToolbarCard({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${card} overflow-hidden`}>
      <div className="flex flex-wrap items-center gap-2 border-b border-studio-line p-3 sm:px-4">
        <Skeleton className="h-9 w-72 max-w-full" />
        <Skeleton className="ml-auto h-9 w-28" />
      </div>
      {children}
    </div>
  );
}

export function SecurityOverviewSkeleton() {
  return (
    <Status label="Loading security overview">
      <div className="space-y-5">
        <HeaderAndTabs />
        <OverviewBody />
      </div>
    </Status>
  );
}

export function SecurityTeamSkeleton() {
  return (
    <Status label="Loading team">
      <div className="space-y-5">
        <HeaderAndTabs action />
        <ToolbarCard>
          <TeamRowsBody />
        </ToolbarCard>
      </div>
    </Status>
  );
}

export function SecurityRolesSkeleton() {
  return (
    <Status label="Loading roles">
      <div className="space-y-5">
        <HeaderAndTabs />
        <RolesBody />
      </div>
    </Status>
  );
}

export function SecurityAuditSkeleton() {
  return (
    <Status label="Loading audit log">
      <div className="space-y-5">
        <HeaderAndTabs />
        <ToolbarCard>
          <AuditRowsBody />
        </ToolbarCard>
      </div>
    </Status>
  );
}
