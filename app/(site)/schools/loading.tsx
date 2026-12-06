export default function SchoolsLoading() {
  return (
    <div role="status" aria-label="Loading schools">
      <div className="bg-navy">
        <div className="container-page pb-24 pt-12 sm:pb-28 sm:pt-16">
          <div className="h-3 w-32 animate-pulse rounded bg-white/15" />
          <div className="mt-4 h-9 max-w-lg animate-pulse rounded bg-white/15" />
          <div className="mt-4 h-4 max-w-md animate-pulse rounded bg-white/10" />
        </div>
      </div>
      <div className="bg-surface-alt">
        <div className="container-page pb-14">
          <div className="relative -mt-16 rounded-surface border border-line bg-surface p-4 sm:-mt-20 sm:p-6">
            <div className="h-13 animate-pulse rounded-control bg-surface-alt" />
            <div className="mt-5 flex gap-3">
              <div className="h-11 w-64 animate-pulse rounded-full bg-surface-alt" />
              <div className="h-11 w-44 animate-pulse rounded-full bg-surface-alt" />
            </div>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="rounded-surface border border-line bg-surface p-5">
                <div className="h-4 w-3/4 animate-pulse rounded bg-surface-alt" />
                <div className="mt-2 h-3 w-1/3 animate-pulse rounded bg-surface-alt" />
                <div className="mt-5 h-1.5 animate-pulse rounded-full bg-surface-alt" />
                <div className="mt-6 h-10 animate-pulse rounded-control bg-surface-alt" />
              </div>
            ))}
          </div>
        </div>
      </div>
      <span className="sr-only">Loading schools…</span>
    </div>
  );
}
