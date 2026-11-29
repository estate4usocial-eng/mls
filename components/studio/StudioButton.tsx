"use client";

import Link from "next/link";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { Spinner } from "@/components/ui/Button";
import { cn } from "@/lib/utils/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md";

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors duration-150 whitespace-nowrap " +
  "disabled:pointer-events-none disabled:opacity-50";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-navy text-white hover:bg-navy-deep",
  secondary: "border border-[#c9cccf] bg-white text-[#202223] hover:bg-[#f6f6f7]",
  ghost: "bg-transparent text-[#6d7175] hover:bg-[#f6f6f7] hover:text-[#202223]",
  danger: "bg-[#d72c0d] text-white hover:brightness-110",
};

const SIZES: Record<Size, string> = {
  sm: "h-9 px-3 text-caption font-semibold",
  md: "h-10 px-4 text-small font-semibold",
};

type Common = {
  variant?: Variant;
  size?: Size;
  className?: string;
  children?: ReactNode;
  loading?: boolean;
  /** Stretch to container width. */
  block?: boolean;
};

/** Boxy Studio button — use instead of public `Button` inside the admin console. */
export function StudioButton({
  variant = "primary",
  size = "sm",
  className,
  children,
  loading,
  disabled,
  block,
  type = "button",
  ...props
}: Common & Omit<ComponentPropsWithoutRef<"button">, keyof Common>) {
  return (
    <button
      type={type}
      className={cn(BASE, VARIANTS[variant], SIZES[size], block && "w-full", className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <Spinner className="h-3.5 w-3.5" /> : null}
      {children}
    </button>
  );
}

export function StudioLinkButton({
  variant = "primary",
  size = "sm",
  className,
  children,
  href,
  block,
  ...props
}: Common & { href: string } & Omit<ComponentPropsWithoutRef<typeof Link>, "href" | "className" | "children">) {
  return (
    <Link href={href} className={cn(BASE, VARIANTS[variant], SIZES[size], block && "w-full", className)} {...props}>
      {children}
    </Link>
  );
}
