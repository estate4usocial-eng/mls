import { SECTION_META, type SectionId } from "@/lib/site/types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/**
 * Fields present in what the Studio sent but missing from what the server
 * saved. The backend validator rebuilds each document from the fields it
 * knows, so a Studio that is newer than the deployed backend loses new
 * settings silently; this lets the editor say so instead.
 */
export function droppedFields(sent: unknown, saved: unknown, path: string[] = []): string[][] {
  if (Array.isArray(sent) && Array.isArray(saved)) {
    return sent.flatMap((item, index) => droppedFields(item, saved[index], [...path, String(index)]));
  }
  if (!isRecord(sent) || !isRecord(saved)) return [];
  const out: string[][] = [];
  for (const [key, value] of Object.entries(sent)) {
    if (value === undefined || value === null) continue;
    if (!(key in saved)) out.push([...path, key]);
    else out.push(...droppedFields(value, saved[key], [...path, key]));
  }
  return out;
}

/** "Trending communities: cityOrder" for homepage section paths, else the dotted path. */
export function describeDropped(document: unknown, path: string[]): string {
  if (path[0] === "sections" && isRecord(document) && Array.isArray(document.sections)) {
    const section = document.sections[Number(path[1])];
    const id = isRecord(section) ? (section.id as SectionId) : undefined;
    const label = id && SECTION_META[id] ? SECTION_META[id].label : `Section ${Number(path[1]) + 1}`;
    const field = path.slice(path[2] === "content" ? 3 : 2).join(".");
    return `${label}: ${field}`;
  }
  return path.join(".");
}
