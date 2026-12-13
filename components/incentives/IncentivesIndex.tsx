import { IncentiveCard } from "@/components/incentives/IncentiveCard";
import type { Incentive } from "@/lib/api/homeMappers";

export function IncentivesIndex({ incentives }: { incentives: Incentive[] }) {
  if (incentives.length === 0) {
    return (
      <div className="rounded-surface border border-line bg-surface px-6 py-14 text-center">
        <h2 className="text-h3 text-ink">No incentives listed yet</h2>
        <p className="mx-auto mt-2 max-w-md text-small text-ink-muted">
          Buyer programs will appear here when the HomeAtlas team publishes them.
        </p>
      </div>
    );
  }

  const ordered = [...incentives].sort(
    (a, b) => a.displayOrder - b.displayOrder || a.title.localeCompare(b.title),
  );

  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {ordered.map((incentive) => (
        <li key={incentive.id}>
          <IncentiveCard incentive={incentive} />
        </li>
      ))}
    </ul>
  );
}
