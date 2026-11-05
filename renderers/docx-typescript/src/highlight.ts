import {
  getLumisHighlighter,
  highlightCodeWithHighlighter,
  type HighlightedSegment,
  type SyntaxCategory,
} from "../../shared/lumis";
import type { Theme } from "../../shared/theme";

export type { HighlightedSegment, SyntaxCategory };

const highlighter = await getLumisHighlighter();

export function highlightCode(
  theme: Theme,
  source: string,
  language: string | undefined,
): HighlightedSegment[] {
  return highlightCodeWithHighlighter(theme, highlighter, source, language);
}
