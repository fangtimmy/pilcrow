import {
  baselinePt,
  emToPt,
  loadTheme,
  mmToTwips,
  ptToHalfPoints,
  ptToTwips,
  resolveColor,
  type Alignment,
  type CharacterStyleConfig,
  type SyntaxCategory,
  type TextStyleConfig,
  type Theme,
} from "../../core/theme";
import { docxFonts } from "../../core/fonts";

const DOCX_LANGUAGE = {
  latin: "en-US",
  eastAsia: "zh-CN",
};

const DOCX_STYLE_IDS = {
  title: "Title",
  subtitle: "Subtitle",
  h1: "Heading1",
  h2: "Heading2",
  h3: "Heading3",
  h4: "Heading4",
  body: "Normal",
  list: "ListParagraph",
  quote: "PilcrowQuote",
  codeBlock: "PilcrowCode",
  inlineCode: "PilcrowInlineCode",
  table: "PilcrowTableText",
  tableCaption: "PilcrowTableCaption",
  figureCaption: "PilcrowFigureCaption",
  meta: "PilcrowMeta",
  figure: "PilcrowFigure",
  math: "PilcrowMath",
  rule: "PilcrowRule",
  link: "PilcrowHyperlink",
} satisfies Record<string, string>;

export type DocxFonts = {
  latin: string;
  eastAsia: string;
};

export type DocxSyntaxCategory = SyntaxCategory;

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
  background?: string;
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

function docxAlignment(alignment: Alignment): "left" | "center" | "both" {
  return alignment === "justify" ? "both" : alignment;
}

function docxLineSpacing(style: TextStyleConfig): {
  rule: "auto";
  value: number;
  exactTwips: number;
} {
  return {
    rule: "auto",
    value: Math.round(style.lineHeight * 240),
    exactTwips: ptToTwips(baselinePt(style.sizePt, style.lineHeight)),
  };
}

function docxParagraphStyle(
  theme: Theme,
  style: TextStyleConfig,
  options: {
    styleId: string;
    name: string;
    keepNext?: boolean;
    leftIndentEm?: number;
    align?: Alignment;
    firstLineIndentEm?: number;
    spaceBeforePt?: number;
    spaceAfterPt?: number;
    border?: { side: "left" | "all" | "bottom"; sizePt: number; color: string };
  },
): DocxStyleSpec {
  return {
    styleId: options.styleId,
    name: options.name,
    type: "paragraph",
    fonts: docxFonts(theme, style.font),
    sizePt: style.sizePt,
    sizeHalfPoints: ptToHalfPoints(style.sizePt),
    bold: style.weight >= 600,
    weight: style.weight,
    alignment: docxAlignment(options.align ?? style.align),
    lineSpacing: docxLineSpacing(style),
    spaceBeforeTwips: ptToTwips(options.spaceBeforePt ?? style.spaceBeforePt),
    spaceAfterTwips: ptToTwips(options.spaceAfterPt ?? style.spaceAfterPt),
    firstLineIndentTwips: ptToTwips(
      emToPt(options.firstLineIndentEm ?? style.firstLineIndentEm, style.sizePt),
    ),
    leftIndentTwips:
      options.leftIndentEm === undefined && style.leftIndentEm === undefined
        ? undefined
        : ptToTwips(emToPt(options.leftIndentEm ?? style.leftIndentEm!, style.sizePt)),
    paddingLeftTwips:
      style.paddingLeftEm === undefined
        ? undefined
        : ptToTwips(emToPt(style.paddingLeftEm, style.sizePt)),
    keepNext: options.keepNext ?? false,
    widowControl: true,
    border: options.border
      ? {
          side: options.border.side,
          sizeEighthsPt: Math.round(options.border.sizePt * 8),
          color: resolveColor(theme, options.border.color),
        }
      : undefined,
  };
}

function docxCharacterStyle(
  theme: Theme,
  style: CharacterStyleConfig,
  options: { styleId: string; name: string },
): DocxStyleSpec {
  return {
    styleId: options.styleId,
    name: options.name,
    type: "character",
    fonts: style.font ? docxFonts(theme, style.font) : undefined,
    sizePt: style.sizePt,
    sizeHalfPoints: style.sizePt ? ptToHalfPoints(style.sizePt) : undefined,
    bold: (style.weight ?? 400) >= 600,
    weight: style.weight ?? 400,
    color: resolveColor(theme, style.color),
    background: style.background
      ? resolveColor(theme, style.background)
      : undefined,
    underline: style.underline ?? false,
  };
}

export function buildDocxTheme(theme: Theme): DocxTheme {
  const ids = DOCX_STYLE_IDS;
  const styles: Record<string, DocxStyleSpec> = {
    body: docxParagraphStyle(theme, theme.typography.body, {
      styleId: ids.body!,
      name: "Normal",
    }),
    title: docxParagraphStyle(theme, theme.typography.title, {
      styleId: ids.title!,
      name: "Title",
      keepNext: true,
    }),
    subtitle: docxParagraphStyle(theme, theme.typography.subtitle, {
      styleId: ids.subtitle!,
      name: "Subtitle",
      keepNext: true,
    }),
    h1: docxParagraphStyle(theme, theme.typography.h1, {
      styleId: ids.h1!,
      name: "Heading 1",
      keepNext: true,
    }),
    h2: docxParagraphStyle(theme, theme.typography.h2, {
      styleId: ids.h2!,
      name: "Heading 2",
      keepNext: true,
    }),
    h3: docxParagraphStyle(theme, theme.typography.h3, {
      styleId: ids.h3!,
      name: "Heading 3",
      keepNext: true,
    }),
    h4: docxParagraphStyle(theme, theme.typography.h4, {
      styleId: ids.h4!,
      name: "Heading 4",
      keepNext: true,
    }),
    list: docxParagraphStyle(theme, theme.typography.list, {
      styleId: ids.list!,
      name: "List Paragraph",
      leftIndentEm: theme.typography.list.leftIndentEm,
    }),
    quote: docxParagraphStyle(theme, theme.typography.quote, {
      styleId: ids.quote!,
      name: "Pilcrow Quote",
      leftIndentEm: theme.typography.quote.leftIndentEm,
      border: {
        side: "left",
        sizePt: theme.typography.quote.borderWidthPt!,
        color: theme.typography.quote.borderColor!,
      },
    }),
    codeBlock: docxParagraphStyle(theme, theme.typography.codeBlock, {
      styleId: ids.codeBlock!,
      name: "Pilcrow Code",
    }),
    inlineCode: docxCharacterStyle(theme, theme.typography.inlineCode, {
      styleId: ids.inlineCode!,
      name: "Pilcrow Inline Code",
    }),
    table: docxParagraphStyle(theme, theme.typography.table, {
      styleId: ids.table!,
      name: "Pilcrow Table Text",
    }),
    tableCaption: docxParagraphStyle(theme, theme.typography.caption, {
      styleId: ids.tableCaption!,
      name: "Pilcrow Table Caption",
      keepNext: true,
    }),
    figureCaption: docxParagraphStyle(theme, theme.typography.caption, {
      styleId: ids.figureCaption!,
      name: "Pilcrow Figure Caption",
    }),
    meta: docxParagraphStyle(theme, theme.typography.caption, {
      styleId: ids.meta!,
      name: "Pilcrow Meta",
      align: theme.typography.title.align,
      spaceBeforePt: 0,
      spaceAfterPt: theme.typography.title.spaceAfterPt,
    }),
    figure: docxParagraphStyle(theme, theme.typography.body, {
      styleId: ids.figure!,
      name: "Pilcrow Figure",
      align: "center",
      firstLineIndentEm: 0,
      spaceBeforePt: theme.typography.image.spaceBeforePt,
      spaceAfterPt: theme.typography.image.spaceAfterPt,
      keepNext: true,
    }),
    math: docxParagraphStyle(theme, theme.typography.body, {
      styleId: ids.math!,
      name: "Pilcrow Math",
      align: "center",
      firstLineIndentEm: 0,
      spaceBeforePt: theme.typography.math.spaceBeforePt,
      spaceAfterPt: theme.typography.math.spaceAfterPt,
    }),
    rule: docxParagraphStyle(
      theme,
      {
        ...theme.typography.body,
        sizePt: 1,
        lineHeight: 1,
        weight: 400,
      },
      {
        styleId: ids.rule!,
        name: "Pilcrow Rule",
        firstLineIndentEm: 0,
        keepNext: true,
        spaceBeforePt: theme.typography.rule.spaceBeforePt,
        spaceAfterPt: theme.typography.rule.spaceAfterPt,
        border: {
          side: "bottom",
          sizePt: theme.typography.rule.widthPt,
          color: theme.typography.rule.color,
        },
      },
    ),
    link: docxCharacterStyle(
      theme,
      {
        ...theme.typography.link,
        font: "body",
        sizePt: theme.typography.body.sizePt,
      },
      {
        styleId: ids.link!,
        name: "Pilcrow Hyperlink",
      },
    ),
  };

  const table = theme.typography.table;
  const code = theme.typography.codeBlock;
  return {
    page: {
      widthTwips: mmToTwips(theme.page.widthMm),
      heightTwips: mmToTwips(theme.page.heightMm),
      marginsTwips: {
        top: mmToTwips(theme.page.marginsMm.top),
        right: mmToTwips(theme.page.marginsMm.right),
        bottom: mmToTwips(theme.page.marginsMm.bottom),
        left: mmToTwips(theme.page.marginsMm.left),
      },
    },
    documentDefaults: {
      fonts: docxFonts(theme, "body"),
      sizePt: theme.typography.body.sizePt,
      sizeHalfPoints: ptToHalfPoints(theme.typography.body.sizePt),
      language: DOCX_LANGUAGE,
      color: resolveColor(theme, "text"),
    },
    syntaxHighlighting: theme.syntaxHighlighting,
    styleIds: ids,
    styles,
    table: {
      fonts: docxFonts(theme, table.font),
      sizePt: table.sizePt,
      sizeHalfPoints: ptToHalfPoints(table.sizePt),
      spaceBeforeTwips: ptToTwips(table.spaceBeforePt),
      spaceAfterTwips: ptToTwips(table.spaceAfterPt),
      headerBold: table.headerWeight >= 600,
      borderTop: {
        sizeEighthsPt: Math.round(table.borderTopPt * 8),
        color: resolveColor(theme, table.borderColor),
      },
      borderHeader: {
        sizeEighthsPt: Math.round(table.borderHeaderPt * 8),
        color: resolveColor(theme, table.borderColor),
      },
      borderBottom: {
        sizeEighthsPt: Math.round(table.borderBottomPt * 8),
        color: resolveColor(theme, table.borderColor),
      },
      cellPaddingTwips: ptToTwips(table.cellPaddingPt),
    },
    codeBlock: {
      background: resolveColor(theme, code.background),
      borderSizeEighthsPt: Math.round(code.borderWidthPt * 8),
      borderColor: resolveColor(theme, code.borderColor),
      paddingTopTwips: ptToTwips(code.paddingTopPt),
      paddingRightTwips: ptToTwips(code.paddingRightPt),
      paddingBottomTwips: ptToTwips(code.paddingBottomPt),
      paddingLeftTwips: ptToTwips(code.paddingLeftPt),
    },
  };
}

export async function loadDocxTheme(themeId?: string): Promise<DocxTheme> {
  return buildDocxTheme(await loadTheme(themeId));
}

export function twipsToPt(value: number): number {
  return value / 20;
}
