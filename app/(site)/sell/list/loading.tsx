import { ListPropertyHero } from "@/components/sell/ListPropertyHero";
import { Skeleton } from "@/components/ui/States";

/**
 * Same hero as the page; only the wizard card (which may wait on a `?id=`
 * draft prefetch) is a placeholder, so nothing jumps when the page arrives.
 */
export default function SellListLoading() {
  return (
    <>
      <ListPropertyHero />
      <section className="bg-surface pb-10 pt-5 sm:pb-12 sm:pt-6">
        <div className="container-page">
          <div
            className="space-y-4 rounded-surface border border-line bg-surface p-6"
            role="status"
            aria-label="Loading listing form"
          >
            <Skeleton className="h-7 w-full" />
            <Skeleton className="h-6 w-1/2" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        </div>
      </section>
    </>
  );
}
