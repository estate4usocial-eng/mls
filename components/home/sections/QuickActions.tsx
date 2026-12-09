import Link from "next/link";
import type { ComponentType } from "react";
import {
  IconArrowRight,
  IconBuy,
  IconPrecon,
  IconRent,
  IconSell,
} from "@/components/home/icons";
import { listOf } from "@/lib/site/read";

/**
 * Quick-action cards under the hero (HomeAtlasUI HomePage L204-232).
 * Static by design — these are entry points, not data. Each card is a real
 * link (the reference used onClick buttons), so it is crawlable and
 * middle-clickable.
 */
const ACTIONS: Array<{
  label: string;
  href: string;
  Icon: ComponentType<{ className?: string }>;
}> = [
  { label: "Buy", href: "/listings?transaction_type=sale", Icon: IconBuy },
  { label: "Rent", href: "/listings?transaction_type=rent", Icon: IconRent },
  { label: "Preconstruction", href: "/listings?transaction_type=precon", Icon: IconPrecon },
  { label: "Sell", href: "/sell", Icon: IconSell },
];

const ICONS: Record<string, ComponentType<{ className?: string }>> = {
  buy: IconBuy,
  rent: IconRent,
  precon: IconPrecon,
  sell: IconSell,
};

export function QuickActions({ content }: { content?: Record<string, unknown> }) {
  const custom = listOf<{ icon?: string; label?: string; href?: string }>(content, "items", []);
  const actions = custom.length
    ? custom.map((item) => ({
        label: item.label || "Explore",
        href: item.href || "/listings?transaction_type=sale",
        Icon: ICONS[item.icon || "buy"] ?? IconBuy,
      }))
    : ACTIONS;

  return (
    <section aria-label="Quick actions" className="bg-surface py-6 sm:py-12 lg:py-16">
      <div className="container-page">
        <ul
          className={`grid grid-cols-2 gap-4 ${
            actions.length > 4 ? "lg:grid-cols-3" : "sm:grid-cols-2 lg:grid-cols-4"
          }`}
        >
          {actions.map(({ label, href, Icon }) => (
            <li key={label} className="min-w-0">
              <Link
                href={href}
                className="group flex h-full flex-col items-start justify-between gap-5 rounded-control border border-line bg-surface p-6 shadow-card transition-all hover:border-gold/30 hover:shadow-card-hover focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-navy/40"
              >
                <Icon className="shrink-0 transition-transform group-hover:scale-110" />
                <span className="flex w-full items-center justify-between gap-2">
                  <span className="min-w-0 text-h3 font-semibold text-ink">{label}</span>
                  <IconArrowRight className="text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:text-navy" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
