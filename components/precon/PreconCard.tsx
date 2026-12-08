import { PropertyCard } from "@/components/property/PropertyCard";
import { preconToSummary } from "@/lib/api/cardSummaries";
import type { PreconProject } from "@/lib/api/preconstruction";

/** A pre-con project drawn as the standard listing card, like everywhere else. */
export function PreconCard({ project, priority }: { project: PreconProject; priority?: boolean }) {
  return <PropertyCard property={preconToSummary(project)} priority={priority} />;
}
