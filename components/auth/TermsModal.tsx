"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { TermsScrollBox } from "@/components/legal/TermsScrollBox";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { acceptTermsRequest } from "@/lib/queries/auth";

/**
 * What the board rules ask of a signed-in person before sold data is shown:
 * agree to the Terms of Use once, and confirm their interest every 90 days.
 * Closing it is fine; sold data just stays hidden.
 */
export function TermsModal() {
  const { user, termsDialogOpen, closeTerms, finishTerms } = useAuth();
  const [agree, setAgree] = useState(false);
  const [bonaFide, setBonaFide] = useState(false);
  const accept = useMutation({ mutationFn: acceptTermsRequest });
  const reconfirm = user?.soldAccess === "reconfirm";

  async function submit() {
    try {
      const data = await accept.mutateAsync();
      if (data.user) finishTerms(data.user);
      setAgree(false);
      setBonaFide(false);
    } catch {
      // Shown below from accept.error.
    }
  }

  return (
    <Modal
      open={termsDialogOpen}
      onClose={closeTerms}
      title={reconfirm ? "Please confirm your interest" : "Accept the Terms of Use"}
      description={
        reconfirm
          ? "MLS® rules ask us to check every 90 days before we show sold prices."
          : "MLS® rules require this before we can show sold prices, price history and value estimates."
      }
      footer={
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={closeTerms}>
            Not now
          </Button>
          <Button
            variant="primary"
            disabled={!agree || !bonaFide}
            loading={accept.isPending}
            onClick={() => void submit()}
          >
            I agree
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <TermsScrollBox />
        <p className="text-caption text-ink-muted">
          Read the full{" "}
          <Link href="/terms" target="_blank" className="font-medium text-navy underline">
            Terms of Use
          </Link>{" "}
          and{" "}
          <Link href="/privacy" target="_blank" className="font-medium text-navy underline">
            Privacy Policy
          </Link>
          .
        </p>
        <Tick checked={agree} onChange={setAgree}>
          I have read and agree to the Terms of Use and the Privacy Policy, including how my information may be shared
          with PropTx and TRREB.
        </Tick>
        <Tick checked={bonaFide} onChange={setBonaFide}>
          I have a bona fide interest in buying, selling or leasing real estate, and I will use this information for
          personal, non-commercial purposes only.
        </Tick>
        {accept.error ? (
          <p role="alert" className="text-small text-negative">
            {accept.error.message}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

function Tick({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-small text-ink">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 size-4 shrink-0 accent-navy"
      />
      <span>{children}</span>
    </label>
  );
}
