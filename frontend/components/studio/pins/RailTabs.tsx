import Link from "next/link";
import { RAILS, type RailId } from "@/lib/studio/rails";
import { cn } from "@/lib/utils/cn";

/** Switch between the homepage rails that accept pins. */
export function RailTabs({ active }: { active: RailId }) {
  return (
    <nav aria-label="Homepage rails" className="-mx-1 overflow-x-auto pb-1">
      <ul className="flex w-max gap-1 rounded-[11px] border border-studio-line bg-studio-line-soft p-1">
        {RAILS.map((rail) => {
          const current = rail.id === active;
          return (
            <li key={rail.id}>
              <Link
                href={rail.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex h-9 items-center whitespace-nowrap rounded-lg px-3.5 text-caption font-semibold transition-colors",
                  current
                    ? "bg-white text-studio-ink shadow-[0_1px_2px_rgb(0_0_0/0.08)]"
                    : "text-studio-muted hover:text-studio-ink",
                )}
              >
                {rail.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
