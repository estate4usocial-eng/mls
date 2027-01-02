"use client";

import { useAuth } from "@/components/providers/AuthProvider";
import { canViewSold } from "@/lib/sold/gate";
import { cn } from "@/lib/utils/cn";

/**
 * The way to unlock sold data: Sign in / Register, or for someone already
 * signed in, the Terms of Use they still have to accept (openAuth opens that
 * dialog for them).
 */
export function SoldUnlockButtons({
  onUnlocked,
  size = "sm",
  onDark = false,
  className,
}: {
  onUnlocked?: () => void;
  size?: "xs" | "sm" | "md";
  onDark?: boolean;
  className?: string;
}) {
  const { user, openAuth } = useAuth();
  const needsTerms = Boolean(user) && !canViewSold(user);
  const pad = { xs: "px-2 py-0.5 text-[10px]", sm: "px-3.5 py-1.5 text-caption", md: "px-5 py-2.5 text-small" }[size];
  return (
    <div className={cn("flex max-w-full shrink-0 flex-wrap items-center", size === "xs" ? "gap-1" : "gap-2", className)}>
      <button
        type="button"
        onClick={() => openAuth("login", onUnlocked)}
        className={cn(
          "rounded-control font-semibold transition",
          onDark ? "bg-white text-navy hover:bg-surface-alt" : "bg-navy text-white hover:bg-navy-deep",
          pad,
        )}
      >
        {needsTerms ? (size === "xs" ? "See Terms" : "Accept the Terms") : "Sign in"}
      </button>
      {needsTerms ? null : (
        <button
          type="button"
          onClick={() => openAuth("signup", onUnlocked)}
          className={cn(
            "rounded-control border font-semibold transition",
            onDark ? "border-white/80 text-white hover:bg-white/10" : "border-line text-ink hover:bg-surface-alt",
            pad,
          )}
        >
          Register
        </button>
      )}
    </div>
  );
}
