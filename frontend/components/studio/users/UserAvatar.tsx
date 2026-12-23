import { cn } from "@/lib/utils/cn";
import { initials } from "./format";

/** Account photo when the user signed in with Google/Facebook, initials otherwise. */
export function UserAvatar({ name, src, size = "md" }: { name: string; src?: string | null; size?: "sm" | "md" | "lg" }) {
  const box = size === "lg" ? "h-14 w-14 text-[1.125rem]" : size === "sm" ? "h-8 w-8 text-[0.6875rem]" : "h-10 w-10 text-caption";
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" className={cn("shrink-0 rounded-full object-cover", box)} referrerPolicy="no-referrer" />;
  }
  return (
    <span className={cn("grid shrink-0 place-items-center rounded-full bg-studio-accent-soft font-bold text-studio-accent-dark", box)} aria-hidden>
      {initials(name)}
    </span>
  );
}

const DOT = {
  hot: "bg-studio-success",
  warm: "bg-[#b07d1e]",
  cold: "bg-studio-subtle",
  none: "bg-studio-line",
} as const;

/** Small recency dot; the label next to it carries the meaning, never colour alone. */
export function RecencyDot({ tone }: { tone: keyof typeof DOT }) {
  return <span className={cn("inline-block h-2 w-2 shrink-0 rounded-full", DOT[tone])} aria-hidden />;
}
