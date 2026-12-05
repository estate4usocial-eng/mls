"use client";

import { useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

/**
 * False on the server and during hydration, true after. Use it to gate
 * browser-only output such as portals: `typeof document !== "undefined"` in
 * render is false on the server but true during hydration, which makes React
 * discard the server HTML and re-render the whole page (hydration error #418).
 */
export function useIsClient(): boolean {
  return useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
}
