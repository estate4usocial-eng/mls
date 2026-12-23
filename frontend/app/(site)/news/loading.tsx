export default function NewsLoading() {
  return (
    <div className="container-page py-10">
      <div className="mb-8 h-8 w-48 animate-pulse rounded bg-surface-alt" />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <div key={index} className="overflow-hidden rounded-control border border-line">
            <div className="h-35 animate-pulse bg-surface-alt" />
            <div className="space-y-2 p-4">
              <div className="h-4 w-full animate-pulse rounded bg-surface-alt" />
              <div className="h-4 w-2/3 animate-pulse rounded bg-surface-alt" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
