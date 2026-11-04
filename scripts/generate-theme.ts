import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import {
  baselinePt,
  docxFonts,
  emToPt,
  fontStack,
  formatNumber,
  loadTheme,
  mmToTwips,
  PROJECT_ROOT,
  ptToHalfPoints,
  ptToTwips,
  resolveColor,
  type Alignment,
  type BlockStyleConfig,
  type CharacterStyleConfig,
  type TextStyleConfig,
  type Theme,
} from "./theme";

const OUTPUT_DIR = join(PROJECT_ROOT, "theme", "generated");

function cssString(value: string): string {
  return `"${value.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
}

function cssStack(stack: string[]): string {
  return stack.map(cssString).join(", ");
}

function kebab(value: string): string {
  return value.replace(/[A-Z]/g, (character) => `-${character.toLowerCase()}`);
}

function cssTextVariables(prefix: string, style: TextStyleConfig, theme: Theme): string[] {
  const variables = [
    `--pc-${prefix}-font-family: var(--pc-font-${style.font});`,
    `--pc-${prefix}-font-size: ${formatNumber(style.sizePt)}pt;`,
    `--pc-${prefix}-font-weight: ${style.weight};`,
    `--pc-${prefix}-line-height: ${formatNumber(style.lineHeight)};`,
    `--pc-${prefix}-baseline: ${formatNumber(baselinePt(style.sizePt, style.lineHeight))}pt;`,
    `--pc-${prefix}-align: ${style.align};`,
    `--pc-${prefix}-space-before: ${formatNumber(style.spaceBeforePt)}pt;`,
    `--pc-${prefix}-space-after: ${formatNumber(style.spaceAfterPt)}pt;`,
    `--pc-${prefix}-first-line-indent: ${formatNumber(style.firstLineIndentEm)}em;`,
    `--pc-${prefix}-first-line-indent-pt: ${formatNumber(emToPt(style.firstLineIndentEm, style.sizePt))}pt;`,
  ];

  if (style.leftIndentEm !== undefined) {
    variables.push(`--pc-${prefix}-left-indent: ${formatNumber(style.leftIndentEm)}em;`);
    variables.push(
      `--pc-${prefix}-left-indent-pt: ${formatNumber(emToPt(style.leftIndentEm, style.sizePt))}pt;`,
    );
  }
  if (style.paddingLeftEm !== undefined) {
    variables.push(`--pc-${prefix}-padding-left: ${formatNumber(style.paddingLeftEm)}em;`);
  }
  if (style.borderWidthPt !== undefined) {
    variables.push(`--pc-${prefix}-border-width: ${formatNumber(style.borderWidthPt)}pt;`);
  }
  if (style.borderColor !== undefined) {
    variables.push(`--pc-${prefix}-border-color: ${resolveColor(theme, style.borderColor)};`);
  }

  return variables;
}

function renderCss(theme: Theme): string {
  const lines: string[] = [
    "/* Generated from theme/theme.json. Do not edit by hand. */",
  ];

  for (const family of Object.values(theme.fontFamilies)) {
    if (!family.cssAlias || !family.cssFaces) {
      continue;
    }
    for (const face of family.cssFaces) {
      const sources = face.sources.map((source) => `local(${cssString(source)})`).join(", ");
      lines.push("@font-face {");
      lines.push(`  font-family: ${cssString(family.cssAlias)};`);
      lines.push(`  src: ${sources};`);
      lines.push(`  font-style: ${face.style};`);
      lines.push(`  font-weight: ${face.weight};`);
      lines.push("  font-display: block;");
      lines.push("}");
    }
  }

  lines.push("", ":root {");
  lines.push(
    `  --pc-page-width: ${formatNumber(theme.page.widthMm)}mm;`,
    `  --pc-page-height: ${formatNumber(theme.page.heightMm)}mm;`,
    `  --pc-page-margin-top: ${formatNumber(theme.page.marginsMm.top)}mm;`,
    `  --pc-page-margin-right: ${formatNumber(theme.page.marginsMm.right)}mm;`,
    `  --pc-page-margin-bottom: ${formatNumber(theme.page.marginsMm.bottom)}mm;`,
    `  --pc-page-margin-left: ${formatNumber(theme.page.marginsMm.left)}mm;`,
    `  --pc-page-content-width: calc(var(--pc-page-width) - var(--pc-page-margin-left) - var(--pc-page-margin-right));`,
  );

  for (const [name, color] of Object.entries(theme.colors)) {
    lines.push(`  --pc-color-${kebab(name)}: ${color};`);
  }
  for (const [name, color] of Object.entries(theme.syntaxHighlighting)) {
    lines.push(`  --pc-syntax-${kebab(name)}: ${color};`);
  }

  for (const roleId of Object.keys(theme.fontRoles)) {
    lines.push(`  --pc-font-${kebab(roleId)}: ${cssStack(fontStack(theme, roleId, "css"))};`);
  }

  for (const styleKey of [
    "title",
    "subtitle",
    "h1",
    "h2",
    "h3",
    "h4",
    "body",
    "list",
    "quote",
    "caption",
  ] as const) {
    for (const variable of cssTextVariables(styleKey, theme.typography[styleKey], theme)) {
      lines.push(`  ${variable}`);
    }
  }

  const code = theme.typography.codeBlock;
  for (const variable of cssTextVariables("code-block", code as TextStyleConfig, theme)) {
    lines.push(`  ${variable}`);
  }
  lines.push(`  --pc-code-block-background: ${resolveColor(theme, code.background!)};`);
  lines.push(`  --pc-code-block-padding-top: ${formatNumber(code.paddingTopPt!)}pt;`);
  lines.push(`  --pc-code-block-padding-right: ${formatNumber(code.paddingRightPt!)}pt;`);
  lines.push(`  --pc-code-block-padding-bottom: ${formatNumber(code.paddingBottomPt!)}pt;`);
  lines.push(`  --pc-code-block-padding-left: ${formatNumber(code.paddingLeftPt!)}pt;`);

  const inlineCode = theme.typography.inlineCode;
  lines.push(`  --pc-inline-code-font-family: var(--pc-font-${inlineCode.font});`);
  lines.push(`  --pc-inline-code-font-size: ${formatNumber(inlineCode.sizePt!)}pt;`);
  lines.push(`  --pc-inline-code-font-weight: ${inlineCode.weight ?? 400};`);
  lines.push(`  --pc-inline-code-color: ${resolveColor(theme, inlineCode.color)};`);

  const table = theme.typography.table;
  lines.push(`  --pc-table-font-family: var(--pc-font-${table.font});`);
  lines.push(`  --pc-table-font-size: ${formatNumber(table.sizePt)}pt;`);
  lines.push(`  --pc-table-line-height: ${formatNumber(table.lineHeight)};`);
  lines.push(`  --pc-table-space-before: ${formatNumber(table.spaceBeforePt)}pt;`);
  lines.push(`  --pc-table-space-after: ${formatNumber(table.spaceAfterPt)}pt;`);
  lines.push(`  --pc-table-header-weight: ${table.headerWeight};`);
  lines.push(`  --pc-table-border-top: ${formatNumber(table.borderTopPt)}pt;`);
  lines.push(`  --pc-table-border-header: ${formatNumber(table.borderHeaderPt)}pt;`);
  lines.push(`  --pc-table-border-bottom: ${formatNumber(table.borderBottomPt)}pt;`);
  lines.push(`  --pc-table-border-color: ${resolveColor(theme, table.borderColor)};`);
  lines.push(`  --pc-table-cell-padding: ${formatNumber(table.cellPaddingPt)}pt;`);

  const link = theme.typography.link;
  lines.push(`  --pc-link-color: ${resolveColor(theme, link.color)};`);
  lines.push(`  --pc-link-underline: ${link.underline ? "underline" : "none"};`);

  const rule = theme.typography.rule;
  lines.push(`  --pc-rule-width: ${formatNumber(rule.widthPt)}pt;`);
  lines.push(`  --pc-rule-color: ${resolveColor(theme, rule.color)};`);
  lines.push(`  --pc-rule-space-before: ${formatNumber(rule.spaceBeforePt)}pt;`);
  lines.push(`  --pc-rule-space-after: ${formatNumber(rule.spaceAfterPt)}pt;`);

  const image = theme.typography.image;
  lines.push(`  --pc-image-align: ${image.align};`);
  lines.push(`  --pc-image-max-width: ${formatNumber(image.maxWidthPercent)}%;`);
  lines.push(`  --pc-image-space-before: ${formatNumber(image.spaceBeforePt)}pt;`);
  lines.push(`  --pc-image-space-after: ${formatNumber(image.spaceAfterPt)}pt;`);

  const math = theme.typography.math;
  lines.push(`  --pc-math-display-align: ${math.displayAlign};`);
  lines.push(`  --pc-math-space-before: ${formatNumber(math.spaceBeforePt)}pt;`);
  lines.push(`  --pc-math-space-after: ${formatNumber(math.spaceAfterPt)}pt;`);

  lines.push("}");
  lines.push("");
  lines.push("@page {");
  lines.push(`  size: ${formatNumber(theme.page.widthMm)}mm ${formatNumber(theme.page.heightMm)}mm;`);
  lines.push(
    `  margin: ${formatNumber(theme.page.marginsMm.top)}mm ${formatNumber(theme.page.marginsMm.right)}mm ${formatNumber(theme.page.marginsMm.bottom)}mm ${formatNumber(theme.page.marginsMm.left)}mm;`,
  );
  lines.push("}");
  lines.push("");

  return lines.join("\n");
}

const RAW = Symbol("typst-raw");

interface RawTypst {
  [RAW]: string;
}

type TypstValue =
  | string
  | number
  | boolean
  | RawTypst
  | TypstValue[]
  | { [key: string]: TypstValue };

function raw(value: string): RawTypst {
  return { [RAW]: value };
}

function isRaw(value: TypstValue): value is RawTypst {
  return typeof value === "object" && value !== null && RAW in value;
}

function typstValue(value: TypstValue, depth = 0): string {
  if (isRaw(value)) {
    return value[RAW];
  }
  if (typeof value === "string") {
    return JSON.stringify(value);
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return `(${value.map((item) => typstValue(item, depth + 1)).join(", ")},)`;
  }

  const indentation = "  ".repeat(depth);
  const childIndentation = "  ".repeat(depth + 1);
  const entries = Object.entries(value).map(
    ([key, item]) => `${childIndentation}${key}: ${typstValue(item, depth + 1)},`,
  );

  if (entries.length === 0) {
    return "()";
  }
  return `(\n${entries.join("\n")}\n${indentation})`;
}

function typstPt(value: number): RawTypst {
  return raw(`${formatNumber(value)}pt`);
}

function typstFontStack(theme: Theme, roleId: string): RawTypst {
  return raw(`(${fontStack(theme, roleId, "typst").map((font) => JSON.stringify(font)).join(", ")},)`);
}

function typstTextStyle(theme: Theme, style: TextStyleConfig): { [key: string]: TypstValue } {
  const result: { [key: string]: TypstValue } = {
    font: typstFontStack(theme, style.font),
    size: typstPt(style.sizePt),
    lineHeight: style.lineHeight,
    lineHeightPt: typstPt(baselinePt(style.sizePt, style.lineHeight)),
    weight: style.weight,
    align: style.align,
    spaceBefore: typstPt(style.spaceBeforePt),
    spaceAfter: typstPt(style.spaceAfterPt),
    firstLineIndentEm: style.firstLineIndentEm,
    firstLineIndent: typstPt(emToPt(style.firstLineIndentEm, style.sizePt)),
  };

  if (style.leftIndentEm !== undefined) {
    result.leftIndentEm = style.leftIndentEm;
    result.leftIndent = typstPt(emToPt(style.leftIndentEm, style.sizePt));
  }
  if (style.paddingLeftEm !== undefined) {
    result.paddingLeft = typstPt(emToPt(style.paddingLeftEm, style.sizePt));
  }
  if (style.borderWidthPt !== undefined) {
    result.borderWidth = typstPt(style.borderWidthPt);
  }
  if (style.borderColor !== undefined) {
    result.borderColor = resolveColor(theme, style.borderColor);
  }

  return result;
}

function renderTypst(theme: Theme): string {
  const code = theme.typography.codeBlock;
  const inlineCode = theme.typography.inlineCode;
  const table = theme.typography.table;
  const link = theme.typography.link;
  const rule = theme.typography.rule;
  const image = theme.typography.image;
  const math = theme.typography.math;

  const value: TypstValue = {
    page: {
      width: raw(`${formatNumber(theme.page.widthMm)}mm`),
      height: raw(`${formatNumber(theme.page.heightMm)}mm`),
      margin: {
        top: raw(`${formatNumber(theme.page.marginsMm.top)}mm`),
        right: raw(`${formatNumber(theme.page.marginsMm.right)}mm`),
        bottom: raw(`${formatNumber(theme.page.marginsMm.bottom)}mm`),
        left: raw(`${formatNumber(theme.page.marginsMm.left)}mm`),
      },
    },
    color: Object.fromEntries(
      Object.entries(theme.colors).map(([key, color]) => [key, color]),
    ),
    syntax: Object.fromEntries(
      Object.entries(theme.syntaxHighlighting).map(([key, color]) => [key, color]),
    ),
    font: {
      body: typstFontStack(theme, "body"),
      heading: typstFontStack(theme, "heading"),
      mono: typstFontStack(theme, "mono"),
    },
    typography: {
      title: typstTextStyle(theme, theme.typography.title),
      subtitle: typstTextStyle(theme, theme.typography.subtitle),
      h1: typstTextStyle(theme, theme.typography.h1),
      h2: typstTextStyle(theme, theme.typography.h2),
      h3: typstTextStyle(theme, theme.typography.h3),
      h4: typstTextStyle(theme, theme.typography.h4),
      body: typstTextStyle(theme, theme.typography.body),
      list: typstTextStyle(theme, theme.typography.list),
      quote: typstTextStyle(theme, theme.typography.quote),
      caption: typstTextStyle(theme, theme.typography.caption),
      inlineCode: {
        font: typstFontStack(theme, inlineCode.font!),
        size: typstPt(inlineCode.sizePt!),
        weight: inlineCode.weight ?? 400,
        color: resolveColor(theme, inlineCode.color),
      },
      codeBlock: {
        ...typstTextStyle(theme, code as TextStyleConfig),
        background: resolveColor(theme, code.background!),
        paddingTop: typstPt(code.paddingTopPt!),
        paddingRight: typstPt(code.paddingRightPt!),
        paddingBottom: typstPt(code.paddingBottomPt!),
        paddingLeft: typstPt(code.paddingLeftPt!),
      },
      table: {
        font: typstFontStack(theme, table.font),
        size: typstPt(table.sizePt),
        lineHeight: table.lineHeight,
        lineHeightPt: typstPt(baselinePt(table.sizePt, table.lineHeight)),
        spaceBefore: typstPt(table.spaceBeforePt),
        spaceAfter: typstPt(table.spaceAfterPt),
        align: table.align,
        weight: table.weight,
        headerWeight: table.headerWeight,
        borderTop: typstPt(table.borderTopPt),
        borderHeader: typstPt(table.borderHeaderPt),
        borderBottom: typstPt(table.borderBottomPt),
        borderColor: resolveColor(theme, table.borderColor),
        cellPadding: typstPt(table.cellPaddingPt),
      },
      link: {
        color: resolveColor(theme, link.color),
        underline: link.underline ?? false,
      },
      rule: {
        width: typstPt(rule.widthPt),
        color: resolveColor(theme, rule.color),
        spaceBefore: typstPt(rule.spaceBeforePt),
        spaceAfter: typstPt(rule.spaceAfterPt),
      },
      image: {
        align: image.align,
        maxWidthPercent: image.maxWidthPercent,
        spaceBefore: typstPt(image.spaceBeforePt),
        spaceAfter: typstPt(image.spaceAfterPt),
      },
      math: {
        displayAlign: math.displayAlign,
        spaceBefore: typstPt(math.spaceBeforePt),
        spaceAfter: typstPt(math.spaceAfterPt),
      },
    },
  };

  return [
    "// Generated from theme/theme.json. Do not edit by hand.",
    `#let pc-theme = ${typstValue(value)}`,
    "",
  ].join("\n");
}

function renderLumisTheme(theme: Theme): string {
  const highlights: Record<
    string,
    { fg: string; bg?: string; italic?: boolean }
  > = {
    normal: {
      fg: resolveColor(theme, "text"),
      bg: resolveColor(theme, "page"),
    },
  };

  for (const [category, scopes] of Object.entries(theme.syntaxScopes)) {
    for (const scope of scopes) {
      highlights[scope] = {
        fg: theme.syntaxHighlighting[category as keyof typeof theme.syntaxHighlighting],
        ...(category === "comment" ? { italic: true } : {}),
      };
    }
  }

  return `${JSON.stringify(
    {
      name: theme.name,
      appearance: "light",
      highlights,
    },
    null,
    2,
  )}\n`;
}

function docxAlignment(alignment: Alignment): "left" | "center" | "both" {
  if (alignment === "justify") {
    return "both";
  }
  return alignment;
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
): Record<string, unknown> {
  const result: Record<string, unknown> = {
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
    keepNext: options.keepNext ?? false,
    widowControl: true,
  };

  const leftIndentEm = options.leftIndentEm ?? style.leftIndentEm;
  if (leftIndentEm !== undefined) {
    result.leftIndentTwips = ptToTwips(emToPt(leftIndentEm, style.sizePt));
  }

  if (style.paddingLeftEm !== undefined) {
    result.paddingLeftTwips = ptToTwips(emToPt(style.paddingLeftEm, style.sizePt));
  }

  if (options.border) {
    result.border = {
      side: options.border.side,
      sizeEighthsPt: Math.round(options.border.sizePt * 8),
      color: resolveColor(theme, options.border.color),
    };
  }

  return result;
}

function docxCharacterStyle(
  theme: Theme,
  style: CharacterStyleConfig,
  options: { styleId: string; name: string },
): Record<string, unknown> {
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
    underline: style.underline ?? false,
  };
}

function renderDocx(theme: Theme): string {
  const ids = theme.docx.styleIds;
  const requiredIds = [
    "title",
    "subtitle",
    "h1",
    "h2",
    "h3",
    "h4",
    "body",
    "list",
    "quote",
    "codeBlock",
    "inlineCode",
    "table",
    "tableCaption",
    "figureCaption",
    "meta",
    "figure",
    "math",
    "rule",
    "link",
  ] as const;

  for (const id of requiredIds) {
    if (!ids[id]) {
      throw new Error(`theme.docx.styleIds.${id} is required`);
    }
  }

  const styles: Record<string, unknown> = {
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
    codeBlock: docxParagraphStyle(theme, theme.typography.codeBlock as TextStyleConfig, {
      styleId: ids.codeBlock!,
      name: "Pilcrow Code",
    }),
    inlineCode: docxCharacterStyle(theme, theme.typography.inlineCode, {
      styleId: ids.inlineCode!,
      name: "Pilcrow Inline Code",
    }),
    table: docxParagraphStyle(theme, theme.typography.table as unknown as TextStyleConfig, {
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
  const docxTheme = {
    generatedFrom: "theme/theme.json",
    version: 1,
    themeName: theme.name,
    page: {
      widthTwips: mmToTwips(theme.page.widthMm),
      heightTwips: mmToTwips(theme.page.heightMm),
      marginsTwips: {
        top: mmToTwips(theme.page.marginsMm.top),
        right: mmToTwips(theme.page.marginsMm.right),
        bottom: mmToTwips(theme.page.marginsMm.bottom),
        left: mmToTwips(theme.page.marginsMm.left),
      },
      columns: 1,
    },
    documentDefaults: {
      fonts: docxFonts(theme, "body"),
      sizePt: theme.typography.body.sizePt,
      sizeHalfPoints: ptToHalfPoints(theme.typography.body.sizePt),
      language: theme.docx.language,
      color: resolveColor(theme, "text"),
    },
    syntaxHighlighting: theme.syntaxHighlighting,
    syntaxScopes: theme.syntaxScopes,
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
      background: resolveColor(theme, code.background!),
      borderSizeEighthsPt: Math.round(code.borderWidthPt! * 8),
      borderColor: resolveColor(theme, code.borderColor!),
      paddingTopTwips: ptToTwips(code.paddingTopPt!),
      paddingRightTwips: ptToTwips(code.paddingRightPt!),
      paddingBottomTwips: ptToTwips(code.paddingBottomPt!),
      paddingLeftTwips: ptToTwips(code.paddingLeftPt!),
    },
    captionPlacement: theme.docx.captionPlacement,
    mathSupport: theme.docx.mathSupport,
  };

  return `${JSON.stringify(docxTheme, null, 2)}\n`;
}

async function readExisting(path: string): Promise<string | null> {
  try {
    return await Bun.file(path).text();
  } catch {
    return null;
  }
}

async function main(): Promise<void> {
  const theme = await loadTheme();
  const outputs: Record<string, string> = {
    [join(OUTPUT_DIR, "theme.css")]: renderCss(theme),
    [join(OUTPUT_DIR, "theme.typ")]: renderTypst(theme),
    [join(OUTPUT_DIR, "lumis-theme.json")]: renderLumisTheme(theme),
    [join(OUTPUT_DIR, "docx-theme.json")]: renderDocx(theme),
  };

  const check = Bun.argv.includes("--check");
  if (check) {
    const stale: string[] = [];
    for (const [path, content] of Object.entries(outputs)) {
      const existing = await readExisting(path);
      if (existing !== content) {
        stale.push(path);
      }
    }
    if (stale.length > 0) {
      console.error("Generated theme files are stale:");
      for (const path of stale) {
        console.error(`- ${path}`);
      }
      console.error("Run `bun run theme:generate`.");
      process.exitCode = 1;
      return;
    }
    console.log(`Theme outputs are current (${Object.keys(outputs).length} files).`);
    return;
  }

  await mkdir(OUTPUT_DIR, { recursive: true });
  for (const [path, content] of Object.entries(outputs)) {
    await Bun.write(path, content);
  }
  console.log(`Generated ${Object.keys(outputs).length} theme files in ${OUTPUT_DIR}.`);
}

await main();
