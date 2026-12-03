import { ValuationWizard } from "@/components/valuation/ValuationWizard";

/**
 * /home-evaluation is a static client page with no data to wait for. The root
 * layout is dynamic (session), so navigation still pauses on this boundary —
 * render the real wizard here instead of a generic form skeleton.
 */
export default function HomeEvaluationLoading() {
  return <ValuationWizard />;
}
