import { resolve } from "node:path";

export const PROJECT_ROOT = resolve(import.meta.dir, "../../..");
export const DEFAULT_THEME_PATH = resolve(
  PROJECT_ROOT,
  "theme/generated/docx-theme.json",
);

export type DocxFonts = {
  latin: string;
  eastAsia: string;
};

export type DocxSyntaxCategory =
  | "comment"
  | "keyword"
  | "string"
  | "number"
  | "function"
  | "type"
  | "property"
  | "meta";

export type DocxStyleSpec = {
  styleId: string;
  name: string;
  type: "paragraph" | "character";
  fonts?: DocxFonts;
  sizePt?: number;
  sizeHalfPoints?: number;
  bold?: boolean;
  weight?: number;
  color?: string;
  underline?: boolean;
  alignment?: "left" | "center" | "both";
  lineSpacing?: {
    rule: "auto";
    value: number;
    exactTwips: number;
  };
  spaceBeforeTwips?: number;
  spaceAfterTwips?: number;
  firstLineIndentTwips?: number;
  leftIndentTwips?: number;
  rightIndentTwips?: number;
  paddingLeftTwips?: number;
  keepNext?: boolean;
  widowControl?: boolean;
  border?: {
    side: "left" | "all" | "bottom";
    sizeEighthsPt: number;
    color: string;
  };
};

export type DocxTheme = {
  page: {
    widthTwips: number;
    heightTwips: number;
    marginsTwips: {
      top: number;
      right: number;
      bottom: number;
      left: number;
    };
  };
  documentDefaults: {
    fonts: DocxFonts;
    sizePt: number;
    sizeHalfPoints: number;
    language: {
      latin: string;
      eastAsia: string;
    };
    color: string;
  };
  syntaxHighlighting: Record<DocxSyntaxCategory, string>;
  syntaxScopes: Record<DocxSyntaxCategory, string[]>;
  styleIds: Record<string, string>;
  styles: Record<string, DocxStyleSpec>;
  table: {
    fonts: DocxFonts;
    sizePt: number;
    sizeHalfPoints: number;
    spaceBeforeTwips: number;
    spaceAfterTwips: number;
    headerBold: boolean;
    borderTop: { sizeEighthsPt: number; color: string };
    borderHeader: { sizeEighthsPt: number; color: string };
    borderBottom: { sizeEighthsPt: number; color: string };
    cellPaddingTwips: number;
  };
  codeBlock: {
    background: string;
    borderSizeEighthsPt: number;
    borderColor: string;
    paddingTopTwips: number;
    paddingRightTwips: number;
    paddingBottomTwips: number;
    paddingLeftTwips: number;
  };
};

export async function loadTheme(path = DEFAULT_THEME_PATH): Promise<DocxTheme> {
  return (await Bun.file(path).json()) as DocxTheme;
}

export function twipsToPt(value: number): number {
  return value / 20;
}
