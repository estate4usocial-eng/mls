import type { ReactNode } from "react";
import { Navbar } from "@/components/layout/Navbar";
import { MapNotices } from "@/components/legal/MapNotices";
import { resolveCompanyContact } from "@/lib/content/company";
import { getChromeDocument } from "@/lib/site/load";
import { LazyAuthModals } from "@/components/auth/LazyAuthModals";
import { CompareTray } from "@/components/property/CompareTray";
import { ChatlingWidget } from "@/components/assistant/ChatlingWidget";
import { PdfLinkViewer } from "@/components/documents/PdfLinkViewer";

/**
 * Full-bleed layout for the map: no announcement bar and no footer.
 * Lock to the viewport so the map + list fill the space under the navbar
 * without a document scrollbar (navbar is 72px / lg:80px — don't hard-code).
 * CompareTray lives here so map pins / list cards can build a shortlist.
 */
export default async function MapLayout({ children }: { children: ReactNode }) {
  const chrome = await getChromeDocument();
  const contact = resolveCompanyContact(chrome?.contact);
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <Navbar links={chrome?.nav.links} ctaLabel={chrome?.nav.ctaLabel} ctaHref={chrome?.nav.ctaHref} />
      <main id="main" className="min-h-0 flex-1 overflow-hidden">
        {children}
      </main>
      <MapNotices
        name={contact.name}
        brokerage={contact.brokerage}
        logoUrl={contact.brokerageLogoUrl}
        logoAlt={contact.brokerageLogoAlt}
      />
      <CompareTray />
      <LazyAuthModals />
      {/* Any link to a PDF opens view-only on the page. */}
      <PdfLinkViewer />
      <ChatlingWidget />
    </div>
  );
}
