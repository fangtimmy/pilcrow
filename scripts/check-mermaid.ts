import { existsSync } from "node:fs";
import { basename, resolve } from "node:path";

import { PROJECT_ROOT } from "../renderers/docx-typescript/src/theme";
import { fontStack, loadTheme } from "./theme";

type PdfTarget = {
  label: string;
  path: string;
};

const decoder = new TextDecoder();
let checks = 0;

function assert(condition: unknown, message: string): asserts condition {
  checks += 1;
  if (!condition) {
    throw new Error(message);
  }
}

function run(command: string[]): string {
  const result = Bun.spawnSync(command, {
    stdout: "pipe",
    stderr: "pipe",
  });
  assert(
    result.exitCode === 0,
    `${command.join(" ")} failed: ${decoder.decode(result.stderr)}`,
  );
  return decoder.decode(result.stdout);
}

function unzipPart(path: string, part: string): string {
  const result = Bun.spawnSync(["unzip", "-p", path, part], {
    stdout: "pipe",
    stderr: "pipe",
  });
  assert(
    result.exitCode === 0,
    `Could not read ${part} from ${path}: ${decoder.decode(result.stderr)}`,
  );
  return decoder.decode(result.stdout);
}

function countMatches(value: string, pattern: RegExp): number {
  return [...value.matchAll(pattern)].length;
}

const theme = await loadTheme();
const diagramFont = fontStack(theme, "heading", "css").join(", ");
const pageWidthPt = theme.page.widthMm * (72 / 25.4);
const pageHeightPt = theme.page.heightMm * (72 / 25.4);

function checkStaticSvg(svg: string, label: string): void {
  assert(
    !/<foreignObject\b/i.test(svg),
    `${label}: SVG contains foreignObject`,
  );
  assert(!/var\(--/i.test(svg), `${label}: SVG contains CSS variables`);
  assert(/\bwidth="\d+(?:\.\d+)?"/.test(svg), `${label}: SVG width`);
  assert(/\bheight="\d+(?:\.\d+)?"/.test(svg), `${label}: SVG height`);
  assert(
    svg.includes(`font-family="${diagramFont}"`),
    `${label}: SVG diagram font`,
  );
}

const htmlPath = resolve(
  PROJECT_ROOT,
  "specimens/output/specimen-mermaid-markdown.html",
);
assert(existsSync(htmlPath), `Missing Markdown HTML: ${htmlPath}`);
const html = await Bun.file(htmlPath).text();
assert(
  countMatches(html, /<figure class="mermaid-diagram">/g) === 2,
  "Markdown: expected two Mermaid figures",
);
const markdownSizes = [
  ...html.matchAll(
    /<img\b[^>]*style="width:([\d.]+)mm;height:([\d.]+)mm"/g,
  ),
].map((match) => ({
  width: Number(match[1]),
  height: Number(match[2]),
}));
assert(
  markdownSizes.some(
    (size) => Math.abs(size.width - 100) < 0.01 && size.height <= 30.01,
  ),
  "Markdown: expected explicit width/height bounding box",
);
assert(
  markdownSizes.some(
    (size) => Math.abs(size.height - 170) < 0.01 && size.width <= 60.01,
  ),
  "Markdown: expected height-constrained proportional scaling",
);
const markdownAssets = [
  ...html.matchAll(/src="assets\/mermaid\/([^"]+\.svg)"/g),
].map((match) => match[1]!);
assert(markdownAssets.length === 2, "Markdown: expected two SVG assets");
for (const asset of markdownAssets) {
  const path = resolve(PROJECT_ROOT, "specimens/output/assets/mermaid", asset);
  assert(existsSync(path), `Markdown: missing ${path}`);
  checkStaticSvg(await Bun.file(path).text(), `Markdown ${asset}`);
}

const typstSource = await Bun.file(
  resolve(PROJECT_ROOT, "specimens/mermaid/specimen.typ"),
).text();
assert(
  typstSource.includes(
    "```mermaid {width=100mm height=30mm} 图 1：基本流程",
  ),
  "Typst sample: missing inline Mermaid fence",
);
assert(
  typstSource.includes(
    '  "judgement-loop.mmd",\n  width: 60mm,\n  height: 170mm,',
  ),
  "Typst sample: missing pilcrow-mermaid file call",
);

const docxChecks = [
  {
    label: "Python DOCX",
    path: resolve(
      PROJECT_ROOT,
      "specimens/output/specimen-mermaid-docx-python.docx",
    ),
  },
  {
    label: "TypeScript DOCX",
    path: resolve(
      PROJECT_ROOT,
      "specimens/output/specimen-mermaid-docx-typescript.docx",
    ),
  },
];

for (const target of docxChecks) {
  assert(existsSync(target.path), `Missing DOCX: ${target.path}`);
  const label = basename(target.path);
  const documentXml = unzipPart(target.path, "word/document.xml");
  const relationships = unzipPart(
    target.path,
    "word/_rels/document.xml.rels",
  );
  const contentTypes = unzipPart(target.path, "\\[Content_Types\\].xml");

  assert(
    countMatches(documentXml, /<asvg:svgBlip\b/g) === 2,
    `${label}: expected two SVG image extensions`,
  );
  assert(
    countMatches(documentXml, /96DAC541-7B7A-43D3-8B79-37D633B846F1/g) === 2,
    `${label}: expected two SVG extension identifiers`,
  );
  const extents = [...documentXml.matchAll(
    /<wp:extent cx="(\d+)" cy="(\d+)"/g,
  )].map((match) => ({
    widthMm: Number(match[1]) / 36_000,
    heightMm: Number(match[2]) / 36_000,
  }));
  assert(extents.length >= 2, `${label}: missing image extents`);
  assert(
    extents.some(
      (extent) =>
        Math.abs(extent.widthMm - 100) < 0.01 &&
        extent.heightMm <= 30.01,
    ),
    `${label}: explicit width/height bounding box`,
  );
  assert(
    extents.some(
      (extent) =>
        Math.abs(extent.heightMm - 170) < 0.01 &&
        extent.widthMm <= 60.01,
    ),
    `${label}: height-constrained proportional scaling`,
  );
  assert(
    countMatches(relationships, /Target="media\/[^"]+\.svg"/g) === 2,
    `${label}: expected two SVG relationships`,
  );
  assert(
    countMatches(relationships, /Target="media\/[^"]+\.png"/g) === 2,
    `${label}: expected two PNG fallback relationships`,
  );
  assert(
    contentTypes.includes('ContentType="image/svg+xml"'),
    `${label}: missing SVG content type`,
  );

  const entries = run(["unzip", "-Z1", target.path]);
  const svgEntries = entries
    .split("\n")
    .filter((entry) => entry.startsWith("word/media/") && entry.endsWith(".svg"));
  const pngEntries = entries
    .split("\n")
    .filter((entry) => entry.startsWith("word/media/") && entry.endsWith(".png"));
  assert(svgEntries.length === 2, `${label}: expected two SVG media parts`);
  assert(pngEntries.length === 2, `${label}: expected two PNG media parts`);
  for (const entry of svgEntries) {
    checkStaticSvg(unzipPart(target.path, entry), `${label} ${entry}`);
  }
}

const pdfTargets: PdfTarget[] = [
  {
    label: "Markdown",
    path: resolve(
      PROJECT_ROOT,
      "specimens/output/specimen-mermaid-markdown.pdf",
    ),
  },
  {
    label: "Typst",
    path: resolve(
      PROJECT_ROOT,
      "specimens/output/specimen-mermaid-typst.pdf",
    ),
  },
  {
    label: "Python DOCX",
    path: resolve(
      PROJECT_ROOT,
      "specimens/output/specimen-mermaid-docx-python.pdf",
    ),
  },
  {
    label: "TypeScript DOCX",
    path: resolve(
      PROJECT_ROOT,
      "specimens/output/specimen-mermaid-docx-typescript.pdf",
    ),
  },
];

for (const target of pdfTargets) {
  assert(existsSync(target.path), `Missing PDF: ${target.path}`);
  const label = basename(target.path);
  const info = run(["pdfinfo", target.path]);
  const pages = info.match(/^Pages:\s+(\d+)$/m);
  assert(pages && Number(pages[1]) > 0, `${label}: missing pages`);
  const size = info.match(/^Page size:\s+([\d.]+) x ([\d.]+) pts/m);
  assert(size, `${label}: missing page size`);
  assert(
    Math.abs(Number(size[1]) - pageWidthPt) < 0.5,
    `${label}: page width`,
  );
  assert(
    Math.abs(Number(size[2]) - pageHeightPt) < 0.5,
    `${label}: page height`,
  );
}

console.log(
  `Mermaid contract: ${checks} checks passed for Markdown, Typst and both DOCX builders.`,
);
