import { PartnerCard } from "@/components/partners/PartnerCard";
import { partnersWithMedia, type Partner } from "@/lib/api/homeMappers";

export function PartnersIndex({ partners }: { partners: Partner[] }) {
  if (partners.length === 0) {
    return (
      <div className="rounded-surface border border-line bg-surface px-6 py-14 text-center">
        <h2 className="text-h3 text-ink">No partners listed yet</h2>
        <p className="mx-auto mt-2 max-w-md text-small text-ink-muted">
          Trusted connections will appear here when the HomeAtlas team publishes them.
        </p>
      </div>
    );
  }

  const ordered = [...partners].sort(
    (a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name),
  );
  const withMedia = partnersWithMedia(ordered);

  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {ordered.map((partner) => (
        <li key={partner.id}>
          <PartnerCard partner={partner} withMedia={withMedia} />
        </li>
      ))}
    </ul>
  );
}
