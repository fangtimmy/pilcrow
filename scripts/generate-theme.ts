import { mkdir } from "node:fs/promises";
import {
  availableThemeIds,
  baselinePt,
  emToPt,
  formatNumber,
  generatedThemeCssPath,
  generatedThemeDir,
  generatedThemeTypstPath,
  loadTheme,
  resolveColor,
  type BlockStyleConfig,
  type TextStyleConfig,
  type Theme,
} from "../core/theme";
import { FONT_FAMILIES, fontStack } from "../core/fonts";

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

function renderCss(theme: Theme, themeId: string): string {
  const lines: string[] = [
    `/* Generated from themes/${themeId}.json. Do not edit by hand. */`,
  ];

  for (const family of Object.values(FONT_FAMILIES)) {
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
  for (const variable of cssTextVariables("code-block", code, theme)) {
    lines.push(`  ${variable}`);
  }
  lines.push(`  --pc-code-block-background: ${resolveColor(theme, code.background)};`);
  lines.push(`  --pc-code-block-padding-top: ${formatNumber(code.paddingTopPt)}pt;`);
  lines.push(`  --pc-code-block-padding-right: ${formatNumber(code.paddingRightPt)}pt;`);
  lines.push(`  --pc-code-block-padding-bottom: ${formatNumber(code.paddingBottomPt)}pt;`);
  lines.push(`  --pc-code-block-padding-left: ${formatNumber(code.paddingLeftPt)}pt;`);

  const inlineCode = theme.typography.inlineCode;
  lines.push(`  --pc-inline-code-font-family: var(--pc-font-${inlineCode.font});`);
  lines.push(`  --pc-inline-code-font-size: ${formatNumber(inlineCode.sizePt!)}pt;`);
  lines.push(`  --pc-inline-code-font-weight: ${inlineCode.weight ?? 400};`);
  lines.push(`  --pc-inline-code-color: ${resolveColor(theme, inlineCode.color)};`);
  const inlineCodeChip = inlineCode.background !== undefined;
  lines.push(
    `  --pc-inline-code-background: ${inlineCodeChip ? resolveColor(theme, inlineCode.background!) : "transparent"};`,
  );
  lines.push(`  --pc-inline-code-padding: ${inlineCodeChip ? "0.12em 0.3em" : "0"};`);
  lines.push(`  --pc-inline-code-radius: ${inlineCodeChip ? "0.25em" : "0"};`);

  const table = theme.typography.table;
  lines.push(`  --pc-table-font-family: var(--pc-font-${table.font});`);
  lines.push(`  --pc-table-font-size: ${formatNumber(table.sizePt)}pt;`);
  lines.push(`  --pc-table-line-height: ${formatNumber(table.lineHeight)};`);
  lines.push(`  --pc-table-align: ${table.align};`);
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
  lines.push(`  --pc-image-max-height: ${formatNumber(image.maxHeightMm)}mm;`);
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

function typstCodeBlock(theme: Theme, style: BlockStyleConfig): { [key: string]: TypstValue } {
  return {
    ...typstTextStyle(theme, style),
    background: resolveColor(theme, style.background),
    paddingTop: typstPt(style.paddingTopPt),
    paddingRight: typstPt(style.paddingRightPt),
    paddingBottom: typstPt(style.paddingBottomPt),
    paddingLeft: typstPt(style.paddingLeftPt),
  };
}

function renderTypst(theme: Theme, themeId: string): string {
  const code = theme.typography.codeBlock;
  const inlineCode = theme.typography.inlineCode;
  const table = theme.typography.table;
  const link = theme.typography.link;
  const rule = theme.typography.rule;
  const image = theme.typography.image;
  const math = theme.typography.math;
  const adapter = theme.typstAdapter;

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
    color: { ...theme.colors },
    syntax: { ...theme.syntaxHighlighting },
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
        background: inlineCode.background
          ? raw(`rgb("${resolveColor(theme, inlineCode.background)}")`)
          : raw("none"),
        padding: inlineCode.background
          ? raw("(x: 0.3em, y: 0.08em)")
          : raw("(x: 0pt, y: 0pt)"),
        radius: inlineCode.background ? raw("0.25em") : raw("0pt"),
      },
      codeBlock: typstCodeBlock(theme, code),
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
        maxHeight: raw(`${formatNumber(image.maxHeightMm)}mm`),
        spaceBefore: typstPt(image.spaceBeforePt),
        spaceAfter: typstPt(image.spaceAfterPt),
      },
      math: {
        displayAlign: math.displayAlign,
        spaceBefore: typstPt(math.spaceBeforePt),
        spaceAfter: typstPt(math.spaceAfterPt),
      },
    },
    typstAdapter: {
      listIndent: typstPt(adapter.listIndentPt),
      headingAbove: adapter.headingAbovePt.map(typstPt),
      headingBelow: adapter.headingBelowPt.map(typstPt),
      quoteAbove: typstPt(adapter.quoteAbovePt),
      codeAbove: typstPt(adapter.codeAbovePt),
      listAbove: typstPt(adapter.listAbovePt),
      titleBelow: typstPt(adapter.titleBelowPt),
      subtitleBelow: typstPt(adapter.subtitleBelowPt),
      metaBelow: typstPt(adapter.metaBelowPt),
    },
  };

  return [
    `// Generated from themes/${themeId}.json. Do not edit by hand.`,
    `#let pc-theme = ${typstValue(value)}`,
    "",
  ].join("\n");
}

async function readExisting(path: string): Promise<string | null> {
  try {
    return await Bun.file(path).text();
  } catch {
    return null;
  }
}

async function main(): Promise<void> {
  const themeIds = await availableThemeIds();
  if (themeIds.length === 0) {
    throw new Error("No themes found.");
  }

  const outputs = new Map<string, string>();
  for (const themeId of themeIds) {
    const theme = await loadTheme(themeId);
    outputs.set(generatedThemeCssPath(themeId), renderCss(theme, themeId));
    outputs.set(generatedThemeTypstPath(themeId), renderTypst(theme, themeId));
  }

  if (Bun.argv.includes("--check")) {
    const stale: string[] = [];
    for (const [path, content] of outputs) {
      if ((await readExisting(path)) !== content) {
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
    console.log(`Theme outputs are current (${themeIds.length} themes).`);
    return;
  }

  for (const themeId of themeIds) {
    await mkdir(generatedThemeDir(themeId), { recursive: true });
  }
  for (const [path, content] of outputs) {
    await Bun.write(path, content);
  }
  console.log(`Generated ${outputs.size} theme files for ${themeIds.join(", ")}.`);
}

await main();
