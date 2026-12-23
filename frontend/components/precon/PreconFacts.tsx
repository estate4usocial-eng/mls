export interface PreconFact {
  label: string;
  value: string | null;
}

export interface PreconFactGroup {
  title: string;
  facts: PreconFact[];
}

/**
 * "Project details" card on the Overview tab, styled like a for-sale
 * listing's Listing Details card. Only fields the project has are listed:
 * pre-construction details come from the Studio form, not a full feed.
 */
/**
 * `flow`: "columns" fills the left column then the right (default); "rows"
 * reads left, right, left, right, keeping the facts' order across each row.
 */
export function PreconFacts({
  groups,
  title = "Project Details",
  flow = "columns",
}: {
  groups: PreconFactGroup[];
  title?: string;
  flow?: "columns" | "rows";
}) {
  const shown = groups
    .map((group) => ({
      title: group.title,
      facts: group.facts.filter((fact): fact is { label: string; value: string } => Boolean(fact.value?.trim())),
    }))
    .filter((group) => group.facts.length > 0);
  if (shown.length === 0) return null;

  return (
    <div className="overflow-hidden rounded-2xl border border-line">
      <div className="border-b border-line bg-surface-alt px-4 py-4 sm:px-6">
        <h2 className="text-[18px] font-semibold text-ink">{title}</h2>
      </div>
      {shown.map((group) => {
        if (flow === "rows") {
          return (
            <div key={group.title}>
              <div className="border-b border-line px-4 py-3 sm:px-6">
                <p className="text-[11px] font-semibold uppercase tracking-[1.5px] text-ink-subtle">{group.title}</p>
              </div>
              <dl className="grid sm:grid-cols-2">
                {group.facts.map((fact, index) => (
                  <FactRow key={fact.label} fact={fact} right={index % 2 === 1} />
                ))}
              </dl>
            </div>
          );
        }
        const half = Math.ceil(group.facts.length / 2);
        return (
          <div key={group.title}>
            <div className="border-b border-line px-4 py-3 sm:px-6">
              <p className="text-[11px] font-semibold uppercase tracking-[1.5px] text-ink-subtle">{group.title}</p>
            </div>
            <div className="grid sm:grid-cols-2">
              <FactColumn facts={group.facts.slice(0, half)} />
              <FactColumn facts={group.facts.slice(half)} borderOnMobile />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function FactRow({ fact, right }: { fact: { label: string; value: string }; right: boolean }) {
  return (
    <div
      className={`flex items-baseline justify-between gap-3 border-b border-line-soft px-4 py-3 text-[13px] sm:px-6${right ? " sm:border-l sm:border-l-line" : ""}`}
    >
      <dt className="shrink-0 text-ink-muted">{fact.label}</dt>
      <dd className="min-w-0 text-right font-medium text-ink">{fact.value}</dd>
    </div>
  );
}

function FactColumn({ facts, borderOnMobile = false }: { facts: Array<{ label: string; value: string }>; borderOnMobile?: boolean }) {
  if (facts.length === 0) return <div className="hidden sm:block" />;
  return (
    <dl className={borderOnMobile ? "border-t border-line sm:border-l sm:border-t-0" : undefined}>
      {facts.map((fact) => (
        <div
          key={fact.label}
          className="flex items-baseline justify-between gap-3 border-b border-line-soft px-4 py-3 text-[13px] sm:px-6"
        >
          <dt className="shrink-0 text-ink-muted">{fact.label}</dt>
          <dd className="min-w-0 text-right font-medium text-ink">{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}
