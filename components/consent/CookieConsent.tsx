"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import {
  COOKIE_SETTINGS_EVENT,
  parseConsent,
  REJECT_ALL,
  ACCEPT_ALL,
  type CookieChoices,
} from "@/lib/consent/cookieConsent";

const STORAGE_KEY = "homeatlas.cookie-consent";

/**
 * Loads tags only after the visitor allows them, and only when an id is set.
 * Empty ids mean the tag is skipped; the dialog still works without them.
 */
function safeTagId(value: string): string {
  return /^[A-Za-z0-9_-]+$/.test(value) ? value : "";
}

function readChoices(): CookieChoices | null {
  try {
    return parseConsent(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

function injectScript(src: string, id: string) {
  if (document.getElementById(id)) return;
  const script = document.createElement("script");
  script.id = id;
  script.async = true;
  script.src = src;
  document.head.appendChild(script);
}

function loadTags(gaId: string, metaPixelId: string, googleAdsId: string) {
  if (gaId || googleAdsId) {
    injectScript(
      `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId || googleAdsId)}`,
      "ha-gtag",
    );
    const inlineId = "ha-gtag-inline";
    if (!document.getElementById(inlineId)) {
      const inline = document.createElement("script");
      inline.id = inlineId;
      const configs = [gaId, googleAdsId].filter(Boolean).map((id) => `gtag('config','${id}');`).join("");
      inline.text = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());${configs}`;
      document.head.appendChild(inline);
    }
  }
  if (metaPixelId && !document.getElementById("ha-meta-pixel")) {
    const inline = document.createElement("script");
    inline.id = "ha-meta-pixel";
    inline.text =
      `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?` +
      `n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;` +
      `n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;` +
      `t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,` +
      `document,'script','https://connect.facebook.net/en_US/fbevents.js');` +
      `fbq('init','${metaPixelId}');fbq('track','PageView');`;
    document.head.appendChild(inline);
  }
}

export function CookieConsent({
  gaMeasurementId = "",
  metaPixelId = "",
  googleAdsId = "",
}: {
  gaMeasurementId?: string;
  metaPixelId?: string;
  googleAdsId?: string;
}) {
  const gaId = safeTagId(gaMeasurementId || process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || "");
  const pixelId = safeTagId(metaPixelId || process.env.NEXT_PUBLIC_META_PIXEL_ID || "");
  const adsId = safeTagId(googleAdsId || process.env.NEXT_PUBLIC_GOOGLE_ADS_ID || "");
  const [open, setOpen] = useState(false);
  const [configuring, setConfiguring] = useState(false);
  const [draft, setDraft] = useState<CookieChoices>(REJECT_ALL);
  // The policy has to be readable before choosing.
  const onPolicy = ["/cookies", "/privacy", "/terms"].includes(usePathname());

  useEffect(() => {
    const stored = readChoices();
    if (stored) loadTags(stored.analytics ? gaId : "", stored.marketing ? pixelId : "", stored.marketing ? adsId : "");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved choice exists only in the browser
    else setOpen(true);
  }, [gaId, pixelId, adsId]);

  useEffect(() => {
    const reopen = () => {
      setDraft(readChoices() ?? REJECT_ALL);
      setConfiguring(true);
      setOpen(true);
    };
    window.addEventListener(COOKIE_SETTINGS_EVENT, reopen);
    return () => window.removeEventListener(COOKIE_SETTINGS_EVENT, reopen);
  }, []);

  function save(next: CookieChoices) {
    const previous = readChoices();
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage blocked: honour the choice for this page view only.
    }
    setOpen(false);
    setConfiguring(false);
    // A tag that is already running can only be removed by a fresh page.
    if ((previous?.analytics && !next.analytics) || (previous?.marketing && !next.marketing)) {
      window.location.reload();
      return;
    }
    loadTags(next.analytics ? gaId : "", next.marketing ? pixelId : "", next.marketing ? adsId : "");
  }

  function dismiss() {
    // Closing is never consent: a first visit counts as a refusal, a reopened
    // dialog keeps what was saved.
    if (readChoices()) {
      setOpen(false);
      setConfiguring(false);
    } else {
      save(REJECT_ALL);
    }
  }

  return (
    <Modal
      open={open && (configuring || !onPolicy)}
      onClose={dismiss}
      title={configuring ? "Cookie settings" : "Your cookie choices"}
      description={
        configuring
          ? "Choose which optional cookies we can use."
          : "Essential cookies keep the site working. Analytics and marketing cookies are used only if you allow them."
      }
      footer={
        configuring ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => save(REJECT_ALL)}>
              Reject all
            </Button>
            <Button variant="primary" onClick={() => save(draft)}>
              Save choices
            </Button>
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-3">
            <Button variant="secondary" onClick={() => save(REJECT_ALL)}>
              Reject all
            </Button>
            <Button variant="secondary" onClick={() => setConfiguring(true)}>
              Essentials only
            </Button>
            <Button variant="primary" onClick={() => save(ACCEPT_ALL)}>
              Accept all
            </Button>
          </div>
        )
      }
    >
      {configuring ? (
        <div className="space-y-3">
          <CookieRow
            title="Essential"
            description="Sign-in, security and your saved preferences. Always on."
            checked
            disabled
          />
          <CookieRow
            title="Analytics"
            description="Google Analytics: which pages are visited, so we can improve the site."
            checked={draft.analytics}
            onChange={(analytics) => setDraft((current) => ({ ...current, analytics }))}
          />
          <CookieRow
            title="Marketing"
            description="Meta Pixel and Google Ads: relevant ads, and how well they work."
            checked={draft.marketing}
            onChange={(marketing) => setDraft((current) => ({ ...current, marketing }))}
          />
        </div>
      ) : (
        <p className="text-small text-ink-muted">
          Choose Essentials only to turn individual cookies on or off. You can change this at any time from Cookie
          settings in the footer. Read our{" "}
          <Link href="/cookies" className="font-medium text-navy hover:underline">
            Cookie Policy
          </Link>
          . By using this website you agree to its{" "}
          <Link href="/terms" className="font-medium text-navy hover:underline">
            Terms of Use
          </Link>
          .
        </p>
      )}
    </Modal>
  );
}

function CookieRow({
  title,
  description,
  checked,
  disabled,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange?: (checked: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 rounded-control border border-line p-4 has-disabled:cursor-default has-disabled:bg-surface-alt">
      <span>
        <span className="block text-small font-semibold text-ink">{title}</span>
        <span className="mt-0.5 block text-caption text-ink-muted">{description}</span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange?.(event.target.checked)}
        className="mt-0.5 size-5 shrink-0 accent-navy"
      />
    </label>
  );
}
