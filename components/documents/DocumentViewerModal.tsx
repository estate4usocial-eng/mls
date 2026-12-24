"use client";

import { Modal } from "@/components/ui/Modal";
import { ReadOnlyDocument } from "@/components/documents/ReadOnlyDocument";
import { documentViewUrl } from "@/lib/documents/viewUrl";

export interface ViewedDocument {
  url: string;
  title: string;
}

/**
 * A document opened on the page in a full-size dialog, view only: no
 * download, print or "open in new tab". Closed when `doc` is null.
 */
export function DocumentViewerModal({ doc, onClose }: { doc: ViewedDocument | null; onClose: () => void }) {
  return (
    <Modal open={doc !== null} onClose={onClose} size="full" title={doc?.title || "Document"}>
      {doc ? (
        <ReadOnlyDocument key={doc.url} src={documentViewUrl(doc.url)} title={doc.title} fill className="h-full" />
      ) : null}
    </Modal>
  );
}
