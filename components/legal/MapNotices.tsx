import Link from "next/link";
import { CREA_TRADEMARKS } from "@/lib/legal/notices";

/**
 * The map has no footer, but every page must name the salesperson and
 * brokerage and carry the trademark statement. One line that opens upwards.
 */
export function MapNotices({
  name,
  brokerage,
  logoUrl,
  logoAlt,
}: {
  name: string;
  brokerage: string;
  logoUrl: string;
  logoAlt: string;
}) {
  return (
    <footer className="relative z-[500] flex shrink-0 items-center gap-2.5 border-t border-line bg-surface px-3 py-1 text-[10px] leading-snug text-ink-muted sm:px-4">
      {logoUrl ? (
        // Uploaded from Studio to any https host, so a plain img rather than next/image.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt={logoAlt} className="h-6 w-auto shrink-0 object-contain" />
      ) : null}
      <p className="min-w-0 shrink-0 font-medium text-ink max-sm:max-w-[45%]">{[name, brokerage].filter(Boolean).join(", ")}</p>
      <p className="hidden min-w-0 flex-1 xl:block">{CREA_TRADEMARKS}</p>
      <details className="ml-auto shrink-0 xl:hidden">
        <summary className="cursor-pointer underline">Trademarks</summary>
        <p className="absolute inset-x-0 bottom-full border-t border-line bg-surface p-3 text-caption shadow-pop">
          {CREA_TRADEMARKS}
        </p>
      </details>
      <Link href="/terms" className="shrink-0 underline">
        Terms
      </Link>
    </footer>
  );
}
