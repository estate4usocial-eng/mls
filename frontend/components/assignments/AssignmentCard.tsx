import { PropertyCard } from "@/components/property/PropertyCard";
import { assignmentToSummary } from "@/lib/api/cardSummaries";
import type { PublicListing } from "@/lib/api/assignments";

/** An assignment drawn as the standard listing card, like everywhere else. */
export function AssignmentCard({ listing, priority }: { listing: PublicListing; priority?: boolean }) {
  return <PropertyCard property={assignmentToSummary(listing)} priority={priority} />;
}
