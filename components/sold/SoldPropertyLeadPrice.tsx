"use client";

import { useSoldLock } from "@/components/sold/useSoldLock";
import { statusLabel } from "@/lib/api/mappers";
import type { PropertyStatus } from "@/lib/types/domain";
import { EMPTY, formatLeasePrice, formatPrice } from "@/lib/utils/format";

/**
 * Detail-page header row, laid out like the pre-construction page: the
 * address (the page's h1), area and MLS® number on the left, the price on
 * the right. Never renders close_price when locked; the sign-in CTA lives in
 * SoldDetailGate below the teaser.
 */
export function SoldPropertyLeadPrice({
  status,
  soldLocked,
  closePrice,
  listPrice,
  isLease,
  boardStatus,
  mls,
  address,
  location,
  brokerage,
}: {
  status: PropertyStatus;
  soldLocked?: boolean;
  closePrice: number | null;
  listPrice: number | null;
  isLease: boolean;
  /** TRREB's own status (MlsStatus), shown next to "For Sale" while active. */
  boardStatus?: string | null;
  mls: string;
  address: string;
  location: string;
  /** Board rules: the listing brokerage is shown with the listing's main details. */
  brokerage: string | null | undefined;
}) {
  const { locked, closePrice: revealedClose } = useSoldLock({
    soldLocked,
    status,
    closePrice,
  });

  const priceLabel =
    listPrice === null
      ? EMPTY
      : isLease
        ? formatLeasePrice(listPrice)
        : formatPrice(listPrice);

  const soldClose = status === "sold" && !locked ? revealedClose : null;
  const headlinePrice =
    soldClose !== null
      ? isLease
        ? formatLeasePrice(soldClose)
        : formatPrice(soldClose)
      : locked && status === "sold"
        ? "Sold"
        : priceLabel;
  const overAsk =
    soldClose !== null && listPrice
      ? ((soldClose - listPrice) / listPrice) * 100
      : null;
  const priceCaption =
    status === "sold"
      ? locked
        ? "Status"
        : isLease
          ? "Leased for"
          : "Sold for"
      : isLease
        ? "Monthly rent"
        : "Asking price";

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <div className="min-w-0 sm:flex-1">
        <h1 className="text-[1.125rem] font-semibold leading-snug text-ink sm:text-[1.25rem]">{address}</h1>
        <p className="mt-1 text-[14px] text-ink-muted">{location || EMPTY}</p>
        <p className="mt-1.5 text-[13px] text-ink-muted">
          MLS® <span className="font-medium text-ink">{mls}</span>
          <span aria-hidden="true"> · </span>
          <span className={status === "active" ? "font-medium text-navy" : undefined}>
            {status === "sold" && locked ? statusLabel("sold", isLease) : statusLabel(status, isLease, boardStatus)}
          </span>
        </p>
        {brokerage ? <p className="mt-1 text-[14px] text-ink">Listed by {brokerage}</p> : null}
      </div>
      <div className="sm:shrink-0 sm:text-right">
        <p className="text-[12px] text-ink-muted">{priceCaption}</p>
        <p className="text-[1.75rem] font-semibold leading-tight text-ink sm:text-[2rem]">{headlinePrice}</p>
        {overAsk !== null && (
          <p className="mt-1.5 flex flex-wrap items-center gap-2 sm:justify-end">
            <span className="text-[14px] text-ink-muted line-through">{priceLabel}</span>
            <span
              className={`inline-flex rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${
                overAsk >= 0 ? "bg-red-100 text-red-600" : "bg-green-100 text-green-700"
              }`}
            >
              {overAsk >= 0 ? "+" : ""}
              {overAsk.toFixed(1)}% {overAsk >= 0 ? "over asking" : "below asking"}
            </span>
          </p>
        )}
        {locked && status === "sold" && (
          <p className="mt-1 text-[13px] text-ink-muted">Sign in to unlock sold price and history</p>
        )}
      </div>
    </div>
  );
}
