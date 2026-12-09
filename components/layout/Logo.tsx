import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils/cn";
import logoOnLight from "@/public/images/brand/homeatlas-logo.png";
import logoOnDark from "@/public/images/brand/homeatlas-logo-white.png";

/** HomeAtlas logo. `tone="dark"` is the white-text version for the dark footer. */
export function Logo({
  tone = "light",
  className,
}: {
  tone?: "light" | "dark";
  className?: string;
}) {
  const light = tone === "light";
  return (
    <Link href="/" className={cn("flex items-center", className)} aria-label="HomeAtlas — home">
      <Image
        src={light ? logoOnLight : logoOnDark}
        alt=""
        // The header logo is on every page above the fold.
        preload={light}
        className={cn("w-auto", light ? "h-10 lg:h-11" : "h-9")}
        sizes={light ? "190px" : "210px"}
      />
    </Link>
  );
}
