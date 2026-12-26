import type { ReactNode } from "react";
import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { ScrollToTop } from "@/components/layout/ScrollToTop";
import { getChromeDocument } from "@/lib/site/load";
import { LazyAuthModals } from "@/components/auth/LazyAuthModals";
import { CompareTray } from "@/components/property/CompareTray";
import { ChatlingWidget } from "@/components/assistant/ChatlingWidget";
import { PdfLinkViewer } from "@/components/documents/PdfLinkViewer";

/** Chrome-wrapped pages. The map search route uses its own full-bleed layout. */
export default async function SiteLayout({ children }: { children: ReactNode }) {
  const chrome = await getChromeDocument();
  return (
    <>
      <AnnouncementBar items={chrome?.announcement.items} />
      <Navbar links={chrome?.nav.links} ctaLabel={chrome?.nav.ctaLabel} ctaHref={chrome?.nav.ctaHref} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <Footer footer={chrome?.footer} contact={chrome?.contact} />
      <LazyAuthModals />
      {/* Mounted at layout level so a compare selection survives navigation. */}
      <CompareTray />
      <ScrollToTop />
      {/* Any link to a PDF opens view-only on the page. */}
      <PdfLinkViewer />
      <ChatlingWidget />
    </>
  );
}
