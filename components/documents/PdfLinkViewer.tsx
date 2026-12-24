"use client";

import { useEffect, useState } from "react";
import { DocumentViewerModal, type ViewedDocument } from "@/components/documents/DocumentViewerModal";
import { isPdfHref } from "@/lib/documents/viewUrl";

/**
 * Opens every link to a PDF on the page in the read-only viewer instead of
 * the browser's own PDF viewer (which has Download and Print). Covers links
 * written into content (blog posts, news, page copy) as well as components.
 * Mounted once by the site and map layouts.
 */
export function PdfLinkViewer() {
  const [doc, setDoc] = useState<ViewedDocument | null>(null);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button > 1) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (!(anchor instanceof HTMLAnchorElement) || !isPdfHref(anchor.href)) return;
      event.preventDefault();
      const label = (anchor.getAttribute("aria-label") || anchor.textContent || "").trim();
      const fromPath = decodeURIComponent(new URL(anchor.href).pathname.split("/").pop() || "");
      setDoc({ url: anchor.href, title: label.length > 2 && label.length < 120 ? label : fromPath || "Document" });
    }
    // Capture, so it runs before a link's own handlers and before navigation.
    document.addEventListener("click", onClick, true);
    // A middle click opens a new tab through "auxclick"; send it to the viewer too.
    document.addEventListener("auxclick", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("auxclick", onClick, true);
    };
  }, []);

  return <DocumentViewerModal doc={doc} onClose={() => setDoc(null)} />;
}
