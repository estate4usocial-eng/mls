"use client";

import { useCallback, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { DocumentViewerModal } from "@/components/documents/DocumentViewerModal";
import type { PreconDocumentType } from "@/lib/api/preconstruction";
import { fetchJson } from "@/lib/queries/fetcher";
import { usePhoneGate } from "@/lib/hooks/usePhoneGate";

export type DocumentState =
  | { status: "idle" }
  | { status: "loading"; type: PreconDocumentType; homeType?: string; index?: number }
  | { status: "ready"; type: PreconDocumentType; homeType?: string; index?: number; url: string; title: string }
  | { status: "error"; type: PreconDocumentType; homeType?: string; index?: number; message: string };

const OPEN_FAILED = "Could not open the document. Please try again.";

const DEFAULT_TITLES: Record<PreconDocumentType, string> = {
  floor_plan: "Floor plans",
  price_list: "Price list",
  brochure: "Brochure",
  document: "Document",
};

async function fetchAccessUrl(vars: {
  projectId: number;
  type: PreconDocumentType;
  homeType?: string;
  index?: number;
}): Promise<string> {
  const body = await fetchJson<{ access_url?: string }>(
    `/api/precon/${vars.projectId}/document`,
    {
      method: "POST",
      body:
        vars.type === "document"
          ? { type: vars.type, index: vars.index }
          : vars.homeType
            ? { type: vars.type, home_type: vars.homeType }
            : { type: vars.type },
      fallback: OPEN_FAILED,
    },
  );
  if (!body?.access_url) throw new Error(OPEN_FAILED);
  return body.access_url;
}

/**
 * Opens a gated pre-con document behind the phone gate, view only.
 *
 * Once the gate passes (sign-in + OTP when needed), the document's access URL
 * is fetched and the document opens in the read-only viewer on the page: no
 * new tab, no browser PDF toolbar, no Download or Print. Render `viewer` once
 * wherever the hook is used; it is the dialog the document opens in.
 */
export function usePreconDocument(projectId: number) {
  const { gate } = usePhoneGate();
  const [state, setState] = useState<DocumentState>({ status: "idle" });
  // A write-only mutation (no cache effect); `state` drives the UI.
  const { mutateAsync: requestAccessUrl } = useMutation({ mutationFn: fetchAccessUrl });

  const run = useCallback(
    async (type: PreconDocumentType, homeType?: string, index?: number, title?: string) => {
      setState({ status: "loading", type, homeType, index });
      try {
        const url = await requestAccessUrl({ projectId, type, homeType, index });
        setState({ status: "ready", type, homeType, index, url, title: title || DEFAULT_TITLES[type] });
      } catch (error) {
        setState({
          status: "error",
          type,
          homeType,
          index,
          message: error instanceof Error ? error.message : OPEN_FAILED,
        });
      }
    },
    [projectId, requestAccessUrl],
  );

  const open = useCallback(
    (type: PreconDocumentType, homeType?: string, index?: number, title?: string) => {
      gate(() => run(type, homeType, index, title));
    },
    [gate, run],
  );

  const reset = useCallback(() => setState({ status: "idle" }), []);

  const viewer = (
    <DocumentViewerModal
      doc={state.status === "ready" ? { url: state.url, title: state.title } : null}
      onClose={reset}
    />
  );

  return { open, state, reset, viewer };
}
