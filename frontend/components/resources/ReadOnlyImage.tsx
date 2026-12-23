"use client";

/** A guide image to look at, not to save: no right-click menu or dragging, hidden when printing. */
export function ReadOnlyImage({ src, alt }: { src: string; alt: string }) {
  return (
    <div
      className="read-only-document select-none"
      onContextMenu={(event) => event.preventDefault()}
      onDragStart={(event) => event.preventDefault()}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- uploaded guide image, any size */}
      <img src={src} alt={alt} draggable={false} className="w-full rounded-surface border border-line" />
    </div>
  );
}
