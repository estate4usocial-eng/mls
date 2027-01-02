import Link from "next/link";
import { PoweredByRealtor } from "@/components/legal/PoweredByRealtor";
import {
  CREA_ACCURACY,
  CREA_COPYRIGHT,
  TRREB_ACCURACY,
  TRREB_BONA_FIDE,
  trrebCopyright,
} from "@/lib/legal/notices";
import { cn } from "@/lib/utils/cn";

/** The notice boards require with sold data, statistics and estimates built on it. */
export function SoldDataNotice({ className }: { className?: string }) {
  return (
    <p className={cn("text-caption leading-relaxed text-ink-muted", className)}>
      {TRREB_BONA_FIDE} {TRREB_ACCURACY} {trrebCopyright()}{" "}
      <Link href="/terms" className="underline hover:text-ink">
        Terms of Use
      </Link>
    </p>
  );
}

/** Credits and disclaimers at the foot of a listing's page. */
export function ListingNotice({
  mls,
  brokerage,
  realtorUrl,
  creaContent = false,
}: {
  mls: string;
  brokerage: string | null;
  /** Set for listings from CREA's DDF®; the others come from PropTx / TRREB. */
  realtorUrl: string | null;
  /** CREA sent the details of a home that has since sold: its notice stays. */
  creaContent?: boolean;
}) {
  return (
    <section aria-label="Listing source and disclaimer" className="mt-10 space-y-3 border-t border-line pt-5 text-caption leading-relaxed text-ink-muted">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {realtorUrl ? <PoweredByRealtor href={realtorUrl} width={125} /> : null}
        <p className="text-ink">
          MLS® {mls}
          {brokerage ? ` · Listed by ${brokerage}` : ""} · Source:{" "}
          {realtorUrl ? "CREA Data Distribution Facility (DDF®)" : "PropTx MLS® / TRREB"}
        </p>
      </div>
      {realtorUrl || creaContent ? (
        <p>
          {CREA_ACCURACY} {CREA_COPYRIGHT}
        </p>
      ) : null}
      <SoldDataNotice />
    </section>
  );
}
