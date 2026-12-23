export default function NewsArticleLoading() {
  return (
    <div className="container-page py-10">
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="h-4 w-24 animate-pulse rounded bg-surface-alt" />
        <div className="h-10 w-full animate-pulse rounded bg-surface-alt" />
        <div className="h-4 w-48 animate-pulse rounded bg-surface-alt" />
        <div className="aspect-video w-full animate-pulse rounded-surface bg-surface-alt" />
        <div className="h-24 w-full animate-pulse rounded bg-surface-alt" />
      </div>
    </div>
  );
}
