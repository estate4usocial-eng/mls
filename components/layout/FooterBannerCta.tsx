"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";

const SellEnquiryDialog = dynamic(
  () => import("@/components/sell/SellEnquiryDialog").then((mod) => mod.SellEnquiryDialog),
  { ssr: false, loading: () => null },
);

/**
 * Footer banner CTA — always opens the sale-or-rent market analysis enquiry.
 */
export function FooterBannerCta({ label }: { label: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        variant="accent"
        size="lg"
        className="w-full shrink-0 sm:w-auto"
        onClick={() => setOpen(true)}
      >
        {label} →
      </Button>
      {open ? (
        <SellEnquiryDialog
          kind="cma"
          onClose={() => setOpen(false)}
          source={{ page: pathname || "/", entry: "footer_banner" }}
        />
      ) : null}
    </>
  );
}
