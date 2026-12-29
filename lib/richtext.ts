/**
 * A deliberately tiny, safe text format for letters:
 *   **bold**, *italic*, blank line = new paragraph, single newline = line break.
 * It produces plain data (never HTML), so there is nothing to inject: React
 * renders every piece as text. This is the "sanitised rich text" — there is no
 * HTML path to sanitise in the first place.
 */

export interface Span {
  text: string;
  bold?: boolean;
  italic?: boolean;
}

const TOKEN = /(\*\*[^*\n][^*]*?\*\*|\*[^*\s][^*\n]*?\*)/g;

export function parseInline(line: string): Span[] {
  const spans: Span[] = [];
  for (const part of line.split(TOKEN)) {
    if (!part) continue;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) spans.push({ text: part.slice(2, -2), bold: true });
    else if (part.startsWith("*") && part.endsWith("*") && part.length > 2 && !part.startsWith("**")) spans.push({ text: part.slice(1, -1), italic: true });
    else spans.push({ text: part });
  }
  return spans;
}

/** Paragraphs → lines → spans. */
export function parseRichText(source: string): Span[][][] {
  return source
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => p.split("\n").map(parseInline));
}

/** Wraps the selected range in a marker (used by the editor's B / I buttons). */
export function wrapSelection(text: string, start: number, end: number, marker: "**" | "*"): { text: string; start: number; end: number } {
  const selected = text.slice(start, end);
  const next = text.slice(0, start) + marker + selected + marker + text.slice(end);
  return { text: next, start: start + marker.length, end: end + marker.length };
}
