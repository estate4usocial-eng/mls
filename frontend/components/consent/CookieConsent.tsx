"use client";

import { useEffect, useRef, useState } from "react";

const STORAGE_KEY = "homeatlas.cookie-consent";
type Choice = "accepted" | "essential";

/**
 * Loads analytics only after the visitor accepts, and only when an id is set.
 * Empty ids mean the tag is skipped — the banner still works without them.
 */
function safeTagId(value: string): string {
  return /^[A-Za-z0-9_-]+$/.test(value) ? value : "";
}

function readChoice(): Choice | null {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === "accepted" || stored === "essential" ? stored : null;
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
  const [choice, setChoice] = useState<Choice | null>(null);
  const [ready, setReady] = useState(false);
  const bannerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stored = readChoice();
    setChoice(stored);
    setReady(true);
    if (stored === "accepted") loadTags(gaId, pixelId, adsId);
  }, [gaId, pixelId, adsId]);

  const showing = ready && !choice;

  // Publish the banner's height while it shows, so floating buttons (the
  // chat bubble) sit above it instead of covering its buttons.
  useEffect(() => {
    const banner = bannerRef.current;
    if (!showing || !banner) return;
    const root = document.documentElement;
    const publish = () => root.style.setProperty("--cookie-banner-height", `${banner.offsetHeight}px`);
    publish();
    const observer = new ResizeObserver(publish);
    observer.observe(banner);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--cookie-banner-height");
    };
  }, [showing]);

  function choose(next: Choice) {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Storage blocked: honour the choice for this page view only.
    }
    setChoice(next);
    if (next === "accepted") loadTags(gaId, pixelId, adsId);
  }

  if (!showing) return null;

  return (
    <div
      ref={bannerRef}
      role="dialog"
      aria-label="Cookie choices"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-surface px-3 py-2.5 shadow-card sm:px-6 sm:py-3"
    >
      <div className="container-page flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <p className="max-w-3xl text-caption leading-snug text-ink sm:text-small sm:leading-normal">
          We use essential cookies to run the site. Analytics and advertising tags load only if you
          allow them.
        </p>
        <div className="flex shrink-0 gap-1.5">
          <button
            type="button"
            onClick={() => choose("essential")}
            className="rounded-control border border-line px-2.5 py-1.5 text-caption font-medium text-ink hover:border-navy"
          >
            Essential only
          </button>
          <button
            type="button"
            onClick={() => choose("accepted")}
            className="rounded-control bg-navy px-2.5 py-1.5 text-caption font-medium text-white hover:bg-navy-deep"
          >
            Allow analytics
          </button>
        </div>
      </div>
    </div>
  );
}
