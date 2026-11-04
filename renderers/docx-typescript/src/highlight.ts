import {
  getLumisHighlighter,
  highlightCodeWithHighlighter,
  type HighlightedSegment,
  type SyntaxCategory,
} from "../../shared/lumis";

export type { HighlightedSegment, SyntaxCategory };

const highlighter = await getLumisHighlighter();

export function highlightCode(
  source: string,
  language: string | undefined,
): HighlightedSegment[] {
  return highlightCodeWithHighlighter(highlighter, source, language);
}
