import { existsSync } from "node:fs";
import { basename, resolve } from "node:path";

import { fontStack } from "../../core/fonts";
import { loadTheme, resolveColor, PROJECT_ROOT } from "../../core/theme";
import { assert, passedChecks, run, unzipPart } from "./harness";
import { assertPdfFonts } from "./pdf-fonts";

function colorHex(value: string): string {
  return value.slice(1).toUpperCase();
}

function styleBlock(styles: string, styleId: string): string | undefined {
  return styles.match(
    new RegExp(
      `<w:style\\b[^>]*\\bw:styleId="${styleId}"[^>]*>([\\s\\S]*?)</w:style>`,
    ),
  )?.[1];
}

const theme = await loadTheme("modern-web");
const codeBackground = resolveColor(theme, theme.typography.codeBlock.background);
const inlineCodeBackground = resolveColor(
  theme,
  theme.typography.inlineCode.background!,
);
const page = resolveColor(theme, "page");
const text = resolveColor(theme, "text");
const link = resolveColor(theme, theme.typography.link.color);

const htmlPath = resolve(
  PROJECT_ROOT,
  "outputs/specimens/specimen-markdown-modern-web.html",
);
assert(existsSync(htmlPath), `Missing Markdown HTML: ${htmlPath}`);
const html = await Bun.file(htmlPath).text();
assert(
  html.includes(`--pc-code-block-background: ${codeBackground};`),
  "modern-web: code block background token",
);
assert(
  html.includes(`--pc-inline-code-background: ${inlineCodeBackground};`),
  "modern-web: inline code background token",
);
assert(
  html.includes(`--pc-link-color: ${link};`),
  "modern-web: link color token",
);
assert(
  html.includes('--pc-font-body: "Liberation Sans"'),
  "modern-web: body sans-serif stack",
);
assert(
  html.includes('--pc-font-heading: "Liberation Sans"'),
  "modern-web: heading sans-serif stack",
);
assert(
  html.includes("font-family: var(--pc-h1-font-family)"),
  "modern-web: heading styles use their own font token",
);
assert(
  html.includes("text-align: var(--pc-table-align)"),
  "modern-web: table cells use the table alignment token",
);
assert(
  html.includes("max-height: var(--pc-image-max-height)"),
  "modern-web: images use the theme maximum height",
);
const codeBlockTag = html.match(/<pre class="lumis code-block"[^>]*>/)?.[0];
assert(codeBlockTag, "modern-web: missing highlighted code block");
assert(
  codeBlockTag.includes(`background-color: ${codeBackground};`),
  "modern-web: Lumis inline background overrides code block theme",
);
assert(
  !codeBlockTag.includes(`background-color: ${page};`),
  "modern-web: code block must not fall back to page background",
);
assert(
  html.includes(`style="color: ${theme.syntaxHighlighting.keyword};"`),
  "modern-web: keyword syntax color",
);

const mermaidAssets = [
  ...html.matchAll(/src="assets\/mermaid\/([^"]+\.svg)"/g),
].map((match) => match[1]!);
assert(mermaidAssets.length === 2, "modern-web: expected two Mermaid assets");
const diagramFont = fontStack(theme, "heading", "css").join(", ");
for (const asset of mermaidAssets) {
  const path = resolve(PROJECT_ROOT, "outputs/specimens/assets/mermaid", asset);
  assert(existsSync(path), `modern-web: missing Mermaid asset ${path}`);
  const svg = await Bun.file(path).text();
  assert(!/<foreignObject\b/i.test(svg), `modern-web ${asset}: foreignObject`);
  assert(!/var\(--/i.test(svg), `modern-web ${asset}: unresolved variables`);
  assert(
    svg.toUpperCase().includes(colorHex(text)),
    `modern-web ${asset}: diagram text color`,
  );
  assert(
    svg.toUpperCase().includes(colorHex(page)),
    `modern-web ${asset}: diagram page color`,
  );
  assert(
    svg.includes(`font-family="${diagramFont}"`),
    `modern-web ${asset}: diagram font`,
  );
}

const docxPath = resolve(
  PROJECT_ROOT,
  "outputs/specimens/specimen-docx-modern-web.docx",
);
assert(existsSync(docxPath), `Missing DOCX: ${docxPath}`);
const stylesXml = unzipPart(docxPath, "word/styles.xml");
const documentXml = unzipPart(docxPath, "word/document.xml");
const inlineCodeStyle = styleBlock(stylesXml, "PilcrowInlineCode");
assert(inlineCodeStyle, "modern-web DOCX: inline code style");
assert(
  inlineCodeStyle.includes(`w:fill="${colorHex(inlineCodeBackground)}"`),
  "modern-web DOCX: inline code shading",
);
const linkStyle = styleBlock(stylesXml, "PilcrowHyperlink");
assert(linkStyle, "modern-web DOCX: hyperlink style");
assert(
  linkStyle.includes(`w:color w:val="${colorHex(link)}"`),
  "modern-web DOCX: link color",
);
assert(
  documentXml.includes(`w:fill="${colorHex(codeBackground)}"`),
  "modern-web DOCX: code block shading",
);

const pdfTargets = [
  "specimen-markdown-modern-web.pdf",
  "specimen-typst-modern-web.pdf",
  "specimen-docx-modern-web.pdf",
];
const pageWidthPt = theme.page.widthMm * (72 / 25.4);
const pageHeightPt = theme.page.heightMm * (72 / 25.4);
for (const name of pdfTargets) {
  const path = resolve(PROJECT_ROOT, "outputs/specimens", name);
  assert(existsSync(path), `Missing PDF: ${path}`);
  const info = run(["pdfinfo", path]);
  const size = info.match(/^Page size:\s+([\d.]+) x ([\d.]+) pts/m);
  assert(size, `${basename(name)}: missing page size`);
  assert(
    Math.abs(Number(size[1]) - pageWidthPt) < 0.5,
    `${basename(name)}: page width`,
  );
  assert(
    Math.abs(Number(size[2]) - pageHeightPt) < 0.5,
    `${basename(name)}: page height`,
  );
  assertPdfFonts(path, theme);
  const textExport = run(["pdftohtml", "-xml", "-stdout", path]);
  const colors = new Set(
    [...textExport.matchAll(/\bcolor="#([0-9A-Fa-f]{6})"/g)]
      .map((match) => match[1]!.toUpperCase())
      .filter((value) => value !== "000000"),
  );
  assert(colors.size >= 6, `${basename(name)}: missing syntax colors`);
  assert(
    colors.has(colorHex(link)),
    `${basename(name)}: missing link color`,
  );
}

console.log(
  `modern-web contract: ${passedChecks()} checks passed.`,
);
