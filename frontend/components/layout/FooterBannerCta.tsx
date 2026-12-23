"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";

const BuyerEnquiryDialog = dynamic(
  () => import("@/components/home/BuyerEnquiryDialog").then((mod) => mod.BuyerEnquiryDialog),
  { ssr: false, loading: () => null },
);

/**
 * Footer banner CTA — opens the buyer enquiry (intent, home type, budget, contact).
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
        <BuyerEnquiryDialog
          onClose={() => setOpen(false)}
          sourcePage={pathname || "/"}
        />
      ) : null}
    </>
  );
}
