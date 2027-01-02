import Link from "next/link";
import {
  CREA_ACCURACY,
  CREA_COPYRIGHT,
  CREA_OPERATOR,
  CREA_TRADEMARKS,
  TRREB_ACCURACY,
  TRREB_BONA_FIDE,
  trrebCopyright,
} from "@/lib/legal/notices";

/** The board wording every page must carry, for the site footer. */
export function SiteNotices() {
  return (
    <section aria-label="Listing data notices" className="space-y-2.5 text-caption leading-relaxed text-white/70">
      <p className="font-semibold text-white">
        By using this website you agree to its{" "}
        <Link href="/terms" className="underline hover:text-gold">
          Terms of Use
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="underline hover:text-gold">
          Privacy Policy
        </Link>
        .
      </p>
      <p>{CREA_OPERATOR}</p>
      <p>{CREA_ACCURACY}</p>
      <p>{CREA_COPYRIGHT}</p>
      <p>{CREA_TRADEMARKS}</p>
      <p>
        {TRREB_BONA_FIDE} {TRREB_ACCURACY} {trrebCopyright()}
      </p>
    </section>
  );
}
