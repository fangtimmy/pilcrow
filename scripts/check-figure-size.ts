import { existsSync } from "node:fs";
import { resolve } from "node:path";

import {
  fitFigureSize,
  parseFigureSizeAttributes,
  splitLeadingFigureSizeAttributes,
} from "../renderers/shared/figure-size";
import { mermaidSizeWarnings } from "../renderers/shared/mermaid";
import { PROJECT_ROOT } from "../renderers/docx-typescript/src/theme";

const decoder = new TextDecoder();
let checks = 0;

function assert(condition: unknown, message: string): asserts condition {
  checks += 1;
  if (!condition) {
    throw new Error(message);
  }
}

function close(actual: number, expected: number): boolean {
  return Math.abs(actual - expected) < 0.001;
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

const both = fitFigureSize(100, 200, { widthMm: 50, heightMm: 60 });
assert(close(both.widthMm, 30), "Both bounds: width");
assert(close(both.heightMm, 60), "Both bounds: height");
assert(close(both.scale, 0.3), "Both bounds: scale");

const widthOnly = fitFigureSize(100, 200, { widthMm: 50 });
assert(close(widthOnly.widthMm, 50), "Width-only: width");
assert(close(widthOnly.heightMm, 100), "Width-only: height");

const heightOnly = fitFigureSize(100, 200, { heightMm: 60 });
assert(close(heightOnly.widthMm, 30), "Height-only: width");
assert(close(heightOnly.heightMm, 60), "Height-only: height");

const capped = fitFigureSize(400, 1000);
assert(close(capped.widthMm, 82), "Default cap: width");
assert(close(capped.heightMm, 205), "Default cap: height");
assert(capped.capped, "Default cap: flag");

const small = fitFigureSize(50, 20);
assert(close(small.widthMm, 50), "Small image: should not upscale");
assert(close(small.heightMm, 20), "Small image: reduced height");

const parsed = parseFigureSizeAttributes("{width=90mm height=160mm}");
assert(parsed.widthMm === 90, "Attribute parser: width");
assert(parsed.heightMm === 160, "Attribute parser: height");
const split = splitLeadingFigureSizeAttributes(
  "{width=90mm} 图 1：流程",
);
assert(split.size.widthMm === 90, "Leading attributes: width");
assert(split.rest === "图 1：流程", "Leading attributes: caption");

const warnings = mermaidSizeWarnings({
  widthMm: 100,
  heightMm: 200,
  scale: 0.5,
  capped: true,
});
assert(
  warnings.some((message) => message.includes("200.0mm high")),
  "Warnings: tall figure",
);
assert(
  warnings.some((message) => message.includes("5.3pt")),
  "Warnings: small effective font",
);

const htmlPath = resolve(
  PROJECT_ROOT,
  "specimens/output/specimen-markdown.html",
);
assert(existsSync(htmlPath), `Missing Markdown HTML: ${htmlPath}`);
const html = await Bun.file(htmlPath).text();
assert(
  html.includes('class="image-figure"'),
  "Markdown: standalone image should become a figure",
);
assert(
  html.includes(
    'style="max-width:150mm;max-height:60mm;width:auto;height:auto"',
  ),
  "Markdown: image sizing attributes",
);
assert(
  html.includes("<figcaption>图 1：三条渲染路径共享同一主题</figcaption>"),
  "Markdown: image alt text should become the caption",
);

const typstSource = await Bun.file(
  resolve(PROJECT_ROOT, "renderers/typst/specimen.typ"),
).text();
assert(
  typstSource.includes("width: 150mm,\n  height: 60mm,"),
  "Typst: image sizing arguments",
);

for (const name of [
  "specimen-docx-python.docx",
  "specimen-docx-typescript.docx",
]) {
  const path = resolve(PROJECT_ROOT, "specimens/output", name);
  assert(existsSync(path), `Missing DOCX: ${path}`);
  const xml = unzipPart(path, "word/document.xml");
  assert(
    /<wp:extent cx="5400000" cy="2160000"/.test(xml),
    `${name}: expected 150mm x 60mm image extent`,
  );
}

const python = Bun.spawnSync(
  [
    "uv",
    "run",
    "python",
    "-c",
    [
      "from pilcrow_docx.sizing import fit_figure_size as f",
      "s = f(100, 200, width_mm=50, height_mm=60)",
      "assert abs(s.width_mm - 30) < 0.001",
      "assert abs(s.height_mm - 60) < 0.001",
      "assert abs(s.scale - 0.3) < 0.001",
      "s = f(50, 20)",
      "assert abs(s.width_mm - 50) < 0.001",
      "assert abs(s.height_mm - 20) < 0.001",
    ].join("\n"),
  ],
  {
    cwd: PROJECT_ROOT,
    env: {
      ...process.env,
      PYTHONPATH: resolve(PROJECT_ROOT, "renderers/docx-python"),
    },
    stdout: "pipe",
    stderr: "pipe",
  },
);
assert(
  python.exitCode === 0,
  `Python sizing mismatch: ${decoder.decode(python.stderr)}`,
);

console.log(`Figure sizing contract: ${checks} checks passed.`);
