import { existsSync } from "node:fs";
import { basename, resolve } from "node:path";

import { loadTheme, PROJECT_ROOT } from "../renderers/shared/theme";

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

const targets: PdfTarget[] = [
  {
    label: "Markdown",
    path: resolve(PROJECT_ROOT, "outputs/specimens/specimen-markdown.pdf"),
  },
  {
    label: "Typst",
    path: resolve(PROJECT_ROOT, "outputs/specimens/specimen-typst.pdf"),
  },
  {
    label: "TypeScript DOCX",
    path: resolve(
      PROJECT_ROOT,
      "outputs/specimens/specimen-docx-typescript.pdf",
    ),
  },
];

const theme = await loadTheme();
const targetBaseline =
  theme.typography.body.sizePt * theme.typography.body.lineHeight;
const codeBaseline =
  theme.typography.codeBlock.sizePt * theme.typography.codeBlock.lineHeight;
const targetWidth =
  theme.page.widthMm * (72 / 25.4);
const targetHeight =
  theme.page.heightMm * (72 / 25.4);
for (const target of targets) {
  assert(existsSync(target.path), `Missing PDF: ${target.path}`);
  const label = basename(target.path);

  const info = run(["pdfinfo", target.path]);
  const pages = info.match(/^Pages:\s+(\d+)$/m);
  assert(pages && Number(pages[1]) > 0, `${label}: missing pages`);
  const size = info.match(/^Page size:\s+([\d.]+) x ([\d.]+) pts/m);
  assert(size, `${label}: missing page size`);
  const width = Number(size[1]);
  const height = Number(size[2]);
  assert(Math.abs(width - targetWidth) < 0.5, `${label}: page width`);
  assert(Math.abs(height - targetHeight) < 0.5, `${label}: page height`);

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
    /<word[^>]*yMin="([^"]+)"[^>]*>这是一份用于校准排版的语义样张/,
  )?.[1];
  assert(first, `${label}: body baseline sample`);
  const firstY = Number(first);
  const nextY = Math.min(
    ...[...bbox.matchAll(/<word[^>]*yMin="([^"]+)"/g)]
      .map((match) => Number(match[1]))
      .filter((value) => value > firstY + 0.5),
  );
  assert(Number.isFinite(nextY), `${label}: next body baseline`);
  const baseline = nextY - firstY;
  assert(
    Math.abs(baseline - targetBaseline) < 0.3,
    `${label}: body baseline is ${baseline.toFixed(3)}pt`,
  );

  const textExport = run([
    "pdftohtml",
    "-xml",
    "-stdout",
    target.path,
  ]);
  const codeColors = new Set<string>();
  for (const match of textExport.matchAll(/<fontspec\b[^>]*>/g)) {
    const tag = match[0];
    const color = tag.match(/\bcolor="#([0-9A-Fa-f]{6})"/)?.[1]?.toUpperCase();
    if (color && color !== "000000") {
      codeColors.add(color);
    }
  }
  assert(
    codeColors.size >= 6,
    `${label}: expected Lumis syntax colors, found ${codeColors.size}`,
  );

  const fullBbox = run(["pdftotext", "-bbox", target.path, "-"]);
  const codeLineYs = ["target:", "outputDir:", "strictFonts:"].map(
    (word) => {
      const match = fullBbox.match(
        new RegExp(`<word[^>]*yMin="([^"]+)"[^>]*>${word}</word>`),
      );
      assert(match, `${label}: missing code line ${word}`);
      return Number(match[1]);
    },
  );
  for (const [index, y] of codeLineYs.slice(1).entries()) {
    const measured = y - codeLineYs[index]!;
    assert(
      Math.abs(measured - codeBaseline) < 0.3,
      `${label}: code baseline is ${measured.toFixed(3)}pt`,
    );
  }

  if (label === "specimen-typst.pdf") {
    const bullet = bbox.match(
      /<word xMin="([^"]+)" yMin="[^"]+"[^>]*>•<\/word>/,
    );
    assert(bullet, `${label}: missing list bullet`);
    const expectedX =
      theme.page.marginsMm.left * (72 / 25.4) +
      theme.typstAdapter.listIndentPt;
    assert(
      Math.abs(Number(bullet[1]) - expectedX) < 0.3,
      `${label}: list indent is ${(Number(bullet[1]) - theme.page.marginsMm.left * (72 / 25.4)).toFixed(3)}pt`,
    );
  }
}

console.log(`PDF contract: ${checks} checks passed for ${targets.length} files.`);
