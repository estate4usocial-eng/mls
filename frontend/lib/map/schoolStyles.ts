/**
 * Colours for the map's school layer: pins and official catchment polygons.
 * Elementary and secondary differ so overlapping catchments stay readable.
 */

export const SCHOOL_LEVEL_COLORS = {
  elementary: "#0f766e",
  secondary: "#7c3aed",
} as const;

/** Pins for schools whose board publishes no official catchment. */
export const SCHOOL_NO_CATCHMENT_COLOR = "#94a3b8";

export function schoolLevelColor(level: string): string {
  return level.toLowerCase() === "secondary"
    ? SCHOOL_LEVEL_COLORS.secondary
    : SCHOOL_LEVEL_COLORS.elementary;
}

/** Zoom at which pins / catchments are requested (wider views are too dense). */
export const SCHOOL_PINS_MIN_ZOOM = 12;
export const SCHOOL_CATCHMENTS_MIN_ZOOM = 13;
