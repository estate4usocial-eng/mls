function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

function splitLongPlainText(text: string): string[] {
  const sentences = text.match(/[^.!?]+[.!?]+["']?(?:\s+|$)|[^.!?]+$/g) ?? [text];
  const paragraphs: string[] = [];
  let bucket = "";

  for (const raw of sentences) {
    const sentence = raw.replace(/\s+/g, " ").trim();
    if (!sentence) continue;
    const next = bucket ? `${bucket} ${sentence}` : sentence;
    if (bucket && (next.length > 220 || bucket.length > 160)) {
      paragraphs.push(bucket);
      bucket = sentence;
    } else {
      bucket = next;
    }
  }
  if (bucket) paragraphs.push(bucket);
  return paragraphs.length > 0 ? paragraphs : [text];
}

/** Turn RSS / HTML summary into readable paragraphs (never one wall of text). */
export function summaryParagraphs(html: string): string[] {
  if (!html.trim()) return [];

  const withBreaks = decodeEntities(html)
    .replace(/\r\n?/g, "\n")
    .replace(/<\/(p|div|h[1-6]|li|blockquote|section|article)>/gi, "\n\n")
    .replace(/<(p|div|h[1-6]|li|blockquote|section|article)\b[^>]*>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?(ul|ol|figure|figcaption|table|thead|tbody|tr)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n");

  let parts = withBreaks
    .split(/\n{2,}/)
    .map((part) => part.replace(/[ \t]+/g, " ").replace(/\n+/g, " ").trim())
    .filter(Boolean);

  // Plain RSS blobs with no markup — split long runs into short paragraphs.
  if (parts.length === 1 && parts[0]!.length > 220) {
    parts = splitLongPlainText(parts[0]!);
  }

  return parts;
}
