import {
  getLumisHighlighter,
  highlightCodeWithHighlighter,
  type HighlightedSegment,
  type SyntaxCategory,
} from "../../core/lumis";
import type { Theme } from "../../core/theme";

export type { HighlightedSegment, SyntaxCategory };

const highlighter = await getLumisHighlighter();

export function highlightCode(
  theme: Theme,
  source: string,
  language: string | undefined,
): HighlightedSegment[] {
  return highlightCodeWithHighlighter(theme, highlighter, source, language);
}
