"use client";

import { useAuth } from "@/components/providers/AuthProvider";
import { canViewSold, isSoldDataLocked, safeClosePrice } from "@/lib/sold/gate";
import type { ListingTransaction, PropertyStatus } from "@/lib/types/domain";

/** Hook for sold UI surfaces — lock flag + a close price that never leaks. */
export function useSoldLock(input: {
  soldLocked?: boolean | null;
  responseSoldLocked?: boolean | null;
  soldLoginRequired?: boolean | null;
  access?: string | null;
  status?: PropertyStatus | string | null;
  transaction?: ListingTransaction | string | null;
  closePrice?: number | null;
}) {
  const { user } = useAuth();
  const locked = isSoldDataLocked({
    isAuthenticated: canViewSold(user),
    soldLocked: input.soldLocked,
    responseSoldLocked: input.responseSoldLocked,
    soldLoginRequired: input.soldLoginRequired,
    access: input.access,
    status: input.status,
    transaction: input.transaction,
  });
  const closePrice = safeClosePrice(user, input.closePrice, input.soldLocked || locked);
  return { user, locked, closePrice };
}
