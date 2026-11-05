import { existsSync } from "node:fs";
import { basename, resolve } from "node:path";

import { PROJECT_ROOT } from "../renderers/docx-typescript/src/theme";

type PdfTarget = {
  label: string;
  path: string;
  fonts: readonly string[];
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

function checkStaticSvg(svg: string, label: string): void {
  assert(
    !/<foreignObject\b/i.test(svg),
    `${label}: SVG contains foreignObject`,
  );
  assert(!/var\(--/i.test(svg), `${label}: SVG contains CSS variables`);
  assert(/\bwidth="\d+(?:\.\d+)?"/.test(svg), `${label}: SVG width`);
  assert(/\bheight="\d+(?:\.\d+)?"/.test(svg), `${label}: SVG height`);
  assert(
    /font-family="Liberation Sans, Dream Han Sans CN/.test(svg),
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
assert(
  html.includes('style="width:100mm;height:14.387mm"'),
  "Markdown: expected explicit width/height bounding box",
);
assert(
  html.includes('style="width:50.135mm;height:170mm"'),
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
        Math.abs(extent.heightMm - 14.387) < 0.01,
    ),
    `${label}: explicit width/height bounding box`,
  );
  assert(
    extents.some(
      (extent) =>
        Math.abs(extent.widthMm - 50.135) < 0.01 &&
        Math.abs(extent.heightMm - 170) < 0.01,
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
    fonts: ["DreamHanSerifCN-W7", "DreamHanSansCN-W8", "LiberationSans"],
  },
  {
    label: "Typst",
    path: resolve(
      PROJECT_ROOT,
      "specimens/output/specimen-mermaid-typst.pdf",
    ),
    fonts: ["DreamHanSerifCN-W7", "DreamHanSansCN-W8", "LiberationSans"],
  },
  {
    label: "Python DOCX",
    path: resolve(
      PROJECT_ROOT,
      "specimens/output/specimen-mermaid-docx-python.pdf",
    ),
    fonts: ["DreamHanSerifCN-W8", "DreamHanSansCN-W9", "LiberationSans"],
  },
  {
    label: "TypeScript DOCX",
    path: resolve(
      PROJECT_ROOT,
      "specimens/output/specimen-mermaid-docx-typescript.pdf",
    ),
    fonts: ["DreamHanSerifCN-W8", "DreamHanSansCN-W9", "LiberationSans"],
  },
];

for (const target of pdfTargets) {
  assert(existsSync(target.path), `Missing PDF: ${target.path}`);
  const label = basename(target.path);
  const info = run(["pdfinfo", target.path]);
  assert(/^Pages:\s+2$/m.test(info), `${label}: expected 2 pages`);
  const size = info.match(/^Page size:\s+([\d.]+) x ([\d.]+) pts/m);
  assert(size, `${label}: missing page size`);
  assert(
    Math.abs(Number(size[1]) - 595.3) < 0.5,
    `${label}: A4 width`,
  );
  assert(
    Math.abs(Number(size[2]) - 841.9) < 0.5,
    `${label}: A4 height`,
  );

  const fonts = run(["pdffonts", target.path]);
  for (const required of target.fonts) {
    assert(fonts.includes(required), `${label}: missing ${required}`);
  }
  assert(
    !/Calibri|Carlito/i.test(fonts),
    `${label}: document font fallback detected`,
  );
}

console.log(
  `Mermaid contract: ${checks} checks passed for Markdown, Typst and both DOCX builders.`,
);
