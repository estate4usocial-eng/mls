"use client";

import Link from "next/link";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { Spinner } from "@/components/ui/Button";
import { cn } from "@/lib/utils/cn";

export type StudioButtonVariant = "primary" | "secondary" | "accent" | "ghost" | "danger" | "danger-outline";
type Variant = StudioButtonVariant;
export type StudioButtonSize = "xs" | "sm" | "md";
type Size = StudioButtonSize;

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-studio-control font-semibold transition-[background-color,border-color,color,box-shadow] duration-150 whitespace-nowrap " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-studio-accent-dark " +
  "disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50";

const VARIANTS: Record<Variant, string> = {
  primary: "border border-studio-ink bg-studio-ink text-white hover:bg-black",
  secondary: "border border-studio-line bg-white text-studio-ink hover:border-studio-input hover:bg-studio-hover",
  accent: "border border-studio-accent bg-studio-accent text-[#1b1b1b] hover:bg-studio-accent-dark hover:border-studio-accent-dark",
  ghost: "border border-transparent bg-transparent text-studio-muted hover:bg-studio-hover hover:text-studio-ink",
  danger: "border border-studio-danger bg-studio-danger text-white hover:brightness-110",
  "danger-outline": "border border-studio-danger-line bg-white text-studio-danger hover:bg-studio-danger-soft",
};

const SIZES: Record<Size, string> = {
  xs: "h-8 px-2.5 text-caption",
  sm: "h-9 px-3.5 text-caption",
  md: "h-10 px-4 text-small",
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

/** Admin console button — use instead of the public `Button` inside the Studio. */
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

/**
 * A plain <a> styled as a button, for downloads and other non-page targets.
 * Next's Link would prefetch the URL, which for an export means running it.
 */
export function StudioAnchorButton({
  variant = "primary",
  size = "sm",
  className,
  children,
  block,
  ...props
}: Omit<Common, "loading"> & Omit<ComponentPropsWithoutRef<"a">, "className" | "children">) {
  return (
    <a className={cn(BASE, VARIANTS[variant], SIZES[size], block && "w-full", className)} {...props}>
      {children}
    </a>
  );
}
