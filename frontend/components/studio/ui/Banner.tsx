import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

export type BannerTone = "info" | "success" | "warning" | "critical";

const STYLES: Record<BannerTone, { box: string; icon: string; Icon: typeof Info }> = {
  info: { box: "border-studio-line bg-studio-soft", icon: "text-studio-ink-soft", Icon: Info },
  success: { box: "border-[#cfe6da] bg-studio-success-soft", icon: "text-studio-success", Icon: CheckCircle2 },
  warning: { box: "border-[#ecdcb4] bg-studio-warning-soft", icon: "text-studio-warning", Icon: AlertTriangle },
  critical: { box: "border-studio-danger-line bg-studio-danger-soft", icon: "text-studio-danger", Icon: XCircle },
};

/** Inline callout for status messages inside pages and cards. */
export function Banner({
  tone = "info",
  title,
  children,
  action,
  className,
}: {
  tone?: BannerTone;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const s = STYLES[tone];
  const Icon = s.Icon;
  return (
    <div
      role={tone === "critical" ? "alert" : "status"}
      className={cn("flex gap-3 rounded-[10px] border px-3.5 py-3 text-small text-studio-ink", s.box, className)}
    >
      <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", s.icon)} aria-hidden />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className={cn("text-studio-ink-soft", Boolean(title) && "mt-0.5")}>{children}</div> : null}
      </div>
      {action ? <div className="shrink-0 self-center">{action}</div> : null}
    </div>
  );
}
