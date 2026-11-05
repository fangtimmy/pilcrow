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

const targets: PdfTarget[] = [
  {
    label: "Markdown",
    path: resolve(PROJECT_ROOT, "specimens/output/specimen-markdown.pdf"),
    fonts: [
      "DreamHanSerifCN-W7",
      "DreamHanSerifCN-W19",
      "DreamHanSansCN-W8",
      "DreamHanSansCN-W21",
      "LiberationSerif",
      "LiberationSans",
      "LiberationSans-Bold",
      "MapleMono-NF-CN-Regular",
    ],
  },
  {
    label: "Typst",
    path: resolve(PROJECT_ROOT, "specimens/output/specimen-typst.pdf"),
    fonts: [
      "DreamHanSerifCN-W7",
      "DreamHanSerifCN-W19",
      "DreamHanSansCN-W8",
      "DreamHanSansCN-W21",
      "LiberationSerif",
      "LiberationSans",
      "LiberationSans-Bold",
      "MapleMono-NF-CN-Regular",
    ],
  },
  {
    label: "Python DOCX",
    path: resolve(
      PROJECT_ROOT,
      "specimens/output/specimen-docx-python.pdf",
    ),
    fonts: [
      "DreamHanSerifCN-W8",
      "DreamHanSerifCN-W20",
      "DreamHanSansCN-W9",
      "DreamHanSansCN-W21",
      "LiberationSerif",
      "LiberationSans",
      "LiberationSans-Bold",
      "MapleMono-NF-CN-Regular",
    ],
  },
  {
    label: "TypeScript DOCX",
    path: resolve(
      PROJECT_ROOT,
      "specimens/output/specimen-docx-typescript.pdf",
    ),
    fonts: [
      "DreamHanSerifCN-W8",
      "DreamHanSerifCN-W20",
      "DreamHanSansCN-W9",
      "DreamHanSansCN-W21",
      "LiberationSerif",
      "LiberationSans",
      "LiberationSans-Bold",
      "MapleMono-NF-CN-Regular",
    ],
  },
];

const theme = (await Bun.file(
  resolve(PROJECT_ROOT, "theme/generated/docx-theme.json"),
).json()) as {
  styles: { body: { lineSpacing: { exactTwips: number } } };
};
const targetBaseline = theme.styles.body.lineSpacing.exactTwips / 20;

for (const target of targets) {
  assert(existsSync(target.path), `Missing PDF: ${target.path}`);
  const label = basename(target.path);

  const info = run(["pdfinfo", target.path]);
  assert(/^Pages:\s+3$/m.test(info), `${label}: expected 3 pages`);
  const size = info.match(/^Page size:\s+([\d.]+) x ([\d.]+) pts/m);
  assert(size, `${label}: missing page size`);
  const width = Number(size[1]);
  const height = Number(size[2]);
  assert(Math.abs(width - 595.28) < 0.5, `${label}: A4 width`);
  assert(Math.abs(height - 841.89) < 0.5, `${label}: A4 height`);

  const fonts = run(["pdffonts", target.path]);
  for (const required of target.fonts) {
    assert(fonts.includes(required), `${label}: missing ${required}`);
  }
  assert(
    !/Calibri|Carlito|PingFang|AvenirNextCondensed/i.test(fonts),
    `${label}: fallback font detected`,
  );

  const bbox = run([
    "pdftotext",
    "-f",
    "1",
    "-l",
    "1",
    "-bbox",
    target.path,
    "-",
  ]);
  const first = bbox.match(
    /<word[^>]*yMin="([^"]+)"[^>]*>这是一份用于校准排版的语义样张。/,
  )?.[1];
  const second = bbox.match(
    /<word[^>]*yMin="([^"]+)"[^>]*>(?:列表|表)、引用、代码、表格、图片和数学公式。/,
  )?.[1];
  assert(first && second, `${label}: body baseline sample`);
  const baseline = Math.abs(Number(second) - Number(first));
  assert(
    Math.abs(baseline - targetBaseline) < 0.3,
    `${label}: body baseline is ${baseline.toFixed(3)}pt`,
  );

  const secondPage = run([
    "pdftohtml",
    "-f",
    "2",
    "-l",
    "2",
    "-xml",
    "-stdout",
    target.path,
  ]);
  const codeColors = new Set<string>();
  for (const match of secondPage.matchAll(/<fontspec\b[^>]*>/g)) {
    const tag = match[0];
    if (!/MapleMono/i.test(tag)) {
      continue;
    }
    const color = tag.match(/\bcolor="#([0-9A-Fa-f]{6})"/)?.[1]?.toUpperCase();
    if (color && color !== "000000") {
      codeColors.add(color);
    }
  }
  assert(
    codeColors.size >= 6,
    `${label}: expected Lumis syntax colors, found ${codeColors.size}`,
  );
}

console.log(`PDF contract: ${checks} checks passed for ${targets.length} files.`);
