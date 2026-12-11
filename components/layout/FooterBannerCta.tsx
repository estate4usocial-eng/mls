"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { Button, LinkButton } from "@/components/ui/Button";

const SellEnquiryDialog = dynamic(
  () => import("@/components/sell/SellEnquiryDialog").then((mod) => mod.SellEnquiryDialog),
  { ssr: false, loading: () => null },
);

const BUTTON_CLASS = "w-full shrink-0 sm:w-auto";

/**
 * Homepage footer banner opens the sale-or-rent market analysis enquiry.
 * Every other page follows the configured banner link.
 */
export function FooterBannerCta({ label, href }: { label: string; href: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const onHome = pathname === "/";

  if (!onHome) {
    return (
      <LinkButton href={href} variant="accent" size="lg" className={BUTTON_CLASS}>
        {label} →
      </LinkButton>
    );
  }

  return (
    <>
      <Button variant="accent" size="lg" className={BUTTON_CLASS} onClick={() => setOpen(true)}>
        {label} →
      </Button>
      {open ? (
        <SellEnquiryDialog
          kind="cma"
          onClose={() => setOpen(false)}
          source={{ page: "/", entry: "home_footer_banner" }}
        />
      ) : null}
    </>
  );
}
