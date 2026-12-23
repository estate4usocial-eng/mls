"use client";

import { useLayoutEffect } from "react";

/*
 * Back / forward must keep the browser's own scroll restore, so remember
 * when the last navigation was a history traversal.
 */
let lastPopAt = 0;
if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => {
    lastPopAt = Date.now();
  });
}

/**
 * Puts a freshly opened page at the top. Mounted in route loading screens:
 * a card clicked far down a long page (homepage rails, listings) otherwise
 * kept that scroll offset, so the short skeleton left the visitor looking at
 * the footer until the real page streamed in.
 */
export function ScrollTopOnMount() {
  useLayoutEffect(() => {
    if (Date.now() - lastPopAt < 1500) return;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, []);
  return null;
}
