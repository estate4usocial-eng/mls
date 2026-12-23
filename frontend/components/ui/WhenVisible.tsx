"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Mounts `children` only once this spot comes within `margin` of the
 * viewport. Until then it renders `fallback` (or an empty block of
 * `minHeight`), so below-the-fold sections don't download data, run effects or
 * hydrate on page load. Once shown it stays mounted.
 */
export function WhenVisible({
  children,
  fallback = null,
  margin = "900px",
  minHeight = 320,
}: {
  children: ReactNode;
  fallback?: ReactNode;
  margin?: string;
  minHeight?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      const frame = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(frame);
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: `${margin} 0px ${margin} 0px` },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [margin]);

  if (visible) return <>{children}</>;
  return (
    <div ref={ref} style={fallback ? undefined : { minHeight }}>
      {fallback}
    </div>
  );
}
