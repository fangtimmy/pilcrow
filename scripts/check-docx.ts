import { existsSync } from "node:fs";
import { basename, resolve } from "node:path";

import { PROJECT_ROOT } from "../renderers/docx-typescript/src/theme";

type Theme = {
  page: {
    widthTwips: number;
    heightTwips: number;
    marginsTwips: Record<"top" | "right" | "bottom" | "left", number>;
  };
  styleIds: Record<string, string>;
  syntaxHighlighting: Record<string, string>;
  documentDefaults: {
    fonts: { latin: string; eastAsia: string };
  };
  styles: Record<
    string,
    {
      styleId: string;
      type: "paragraph" | "character";
      fonts?: { latin: string; eastAsia: string };
      sizeHalfPoints?: number;
      bold?: boolean;
      alignment?: "left" | "center" | "both";
      lineSpacing?: { exactTwips: number };
      firstLineIndentTwips?: number;
      leftIndentTwips?: number;
      border?: { side: "left" | "all" | "bottom" };
    }
  >;
};

const decoder = new TextDecoder();
let checks = 0;

function assert(condition: unknown, message: string): asserts condition {
  checks += 1;
  if (!condition) {
    throw new Error(message);
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function unzipPart(path: string, part: string): string {
  const result = Bun.spawnSync(["unzip", "-p", path, part], {
    stdout: "pipe",
    stderr: "pipe",
  });
  if (result.exitCode !== 0) {
    throw new Error(
      `Could not read ${part} from ${path}: ${decoder.decode(result.stderr)}`,
    );
  }
  return decoder.decode(result.stdout);
}

function styleBlock(styles: string, id: string): string | undefined {
  const pattern = new RegExp(
    `<w:style\\b[^>]*\\bw:styleId="${escapeRegExp(id)}"[^>]*>([\\s\\S]*?)</w:style>`,
  );
  return styles.match(pattern)?.[1];
}

function tag(xml: string, name: string): string | undefined {
  return xml.match(new RegExp(`<${name}\\b[^>]*/?>`))?.[0];
}

function attribute(element: string | undefined, name: string): string | undefined {
  if (!element) {
    return undefined;
  }
  return element.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];
}

function isBold(block: string): boolean {
  const element = tag(block, "w:b");
  if (!element) {
    return false;
  }
  const value = attribute(element, "w:val");
  return value === undefined || !["false", "0", "off"].includes(value);
}

function checkDocument(path: string, theme: Theme): void {
  assert(existsSync(path), `Missing DOCX: ${path}`);
  const documentXml = unzipPart(path, "word/document.xml");
  const stylesXml = unzipPart(path, "word/styles.xml");
  const themeXml = unzipPart(path, "word/theme/theme1.xml");
  const label = basename(path);

  const page = tag(documentXml, "w:pgSz");
  assert(
    attribute(page, "w:w") === String(theme.page.widthTwips),
    `${label}: page width`,
  );
  assert(
    attribute(page, "w:h") === String(theme.page.heightTwips),
    `${label}: page height`,
  );

  const margins = tag(documentXml, "w:pgMar");
  for (const side of ["top", "right", "bottom", "left"] as const) {
    assert(
      attribute(margins, `w:${side}`) === String(theme.page.marginsTwips[side]),
      `${label}: ${side} margin`,
    );
  }
  assert(
    !/<w:(?:header|footer)Reference\b/.test(documentXml),
    `${label}: unexpected header/footer`,
  );

  const defaults = stylesXml.match(
    /<w:docDefaults>([\s\S]*?)<\/w:docDefaults>/,
  )?.[1];
  assert(defaults, `${label}: missing document defaults`);
  assert(
    !/w:(?:ascii|hAnsi|eastAsia|cs)Theme=/.test(defaults),
    `${label}: theme font still overrides document defaults`,
  );
  const defaultFonts = tag(defaults, "w:rFonts");
  assert(
    attribute(defaultFonts, "w:ascii") === theme.documentDefaults.fonts.latin,
    `${label}: default Latin font`,
  );
  assert(
    attribute(defaultFonts, "w:eastAsia") ===
      theme.documentDefaults.fonts.eastAsia,
    `${label}: default CJK font`,
  );

  const majorFont = themeXml.match(
    /<a:majorFont>([\s\S]*?)<\/a:majorFont>/,
  )?.[1];
  const minorFont = themeXml.match(
    /<a:minorFont>([\s\S]*?)<\/a:minorFont>/,
  )?.[1];
  assert(majorFont, `${label}: missing heading theme font`);
  assert(minorFont, `${label}: missing body theme font`);
  const headingFonts =
    theme.styles.title?.fonts ?? theme.documentDefaults.fonts;
  assert(
    majorFont.includes(`<a:latin typeface="${headingFonts.latin}"`),
    `${label}: heading theme Latin font`,
  );
  assert(
    majorFont.includes(`<a:ea typeface="${headingFonts.eastAsia}"`),
    `${label}: heading theme CJK font`,
  );
  assert(
    minorFont.includes(`<a:latin typeface="${theme.documentDefaults.fonts.latin}"`),
    `${label}: body theme Latin font`,
  );
  assert(
    minorFont.includes(`<a:ea typeface="${theme.documentDefaults.fonts.eastAsia}"`),
    `${label}: body theme CJK font`,
  );
  const allowedThemeFonts = new Set([
    theme.documentDefaults.fonts.latin,
    theme.documentDefaults.fonts.eastAsia,
    ...Object.values(theme.styles).flatMap((spec) =>
      spec.fonts ? [spec.fonts.latin, spec.fonts.eastAsia] : []
    ),
  ]);
  const unexpectedThemeFont = [
    ...themeXml.matchAll(/\btypeface="([^"]+)"/g),
  ].find((match) => !allowedThemeFonts.has(match[1]!))?.[1];
  assert(
    unexpectedThemeFont === undefined,
    `${label}: unexpected theme font ${unexpectedThemeFont}`,
  );

  for (const [role, spec] of Object.entries(theme.styles)) {
    const block = styleBlock(stylesXml, spec.styleId);
    assert(block, `${label}: missing ${role} style (${spec.styleId})`);
    if (spec.fonts) {
      const fonts = tag(block, "w:rFonts");
      assert(
        attribute(fonts, "w:ascii") === spec.fonts.latin,
        `${label}: ${role} Latin font`,
      );
      assert(
        attribute(fonts, "w:hAnsi") === spec.fonts.latin,
        `${label}: ${role} high-ANSI font`,
      );
      assert(
        attribute(fonts, "w:eastAsia") === spec.fonts.eastAsia,
        `${label}: ${role} East Asian font`,
      );
      assert(
        attribute(fonts, "w:cs") === spec.fonts.latin,
        `${label}: ${role} complex-script font`,
      );
    }
    if (spec.sizeHalfPoints !== undefined) {
      const size = tag(block, "w:sz");
      assert(
        attribute(size, "w:val") === String(spec.sizeHalfPoints),
        `${label}: ${role} font size`,
      );
    }
    if (spec.bold !== undefined) {
      assert(
        isBold(block) === spec.bold,
        `${label}: ${role} bold state`,
      );
    }
    if (spec.type === "paragraph" && spec.lineSpacing) {
      const spacing = tag(block, "w:spacing");
      assert(
        attribute(spacing, "w:line") === String(spec.lineSpacing.exactTwips),
        `${label}: ${role} line spacing`,
      );
      assert(
        attribute(spacing, "w:lineRule") === "exact",
        `${label}: ${role} line rule`,
      );
    }
    if (spec.type === "paragraph" && spec.alignment) {
      const alignment = tag(block, "w:jc");
      assert(
        attribute(alignment, "w:val") === spec.alignment,
        `${label}: ${role} alignment`,
      );
    }
    if (spec.type === "paragraph" && (spec.firstLineIndentTwips ?? 0) > 0) {
      const indent = tag(block, "w:ind");
      assert(
        attribute(indent, "w:firstLine") === String(spec.firstLineIndentTwips),
        `${label}: ${role} first-line indent`,
      );
    }
    if (spec.border) {
      const borders = block.match(/<w:pBdr>([\s\S]*?)<\/w:pBdr>/)?.[1];
      assert(borders, `${label}: ${role} border container`);
      const sides =
        spec.border.side === "all"
          ? ["top", "bottom", "left", "right"]
          : [spec.border.side];
      for (const side of sides) {
        assert(
          new RegExp(`<w:${side}\\b`).test(borders),
          `${label}: ${role} ${side} border`,
        );
      }
    }
  }

  const title = styleBlock(stylesXml, theme.styleIds.title!)!;
  assert(!/<w:pBdr>/.test(title), `${label}: Title has an inherited border`);

  assert(
    (documentXml.match(/<w:numPr>/g) ?? []).length >= 10,
    `${label}: list numbering`,
  );
  assert(/<m:oMath>/.test(documentXml), `${label}: native OMML`);
  assert(/<w:drawing>/.test(documentXml), `${label}: figure drawing`);
  assert(/<w:tblBorders>/.test(documentXml), `${label}: table borders`);
  for (const [category, color] of Object.entries(theme.syntaxHighlighting)) {
    if (!["comment", "keyword", "string", "type"].includes(category)) {
      continue;
    }
    assert(
      new RegExp(`<w:color\\b[^>]*w:val="${color.slice(1)}"`).test(documentXml),
      `${label}: missing ${category} syntax color`,
    );
  }
}

function checkPdf(path: string): void {
  assert(existsSync(path), `Missing PDF: ${path}`);
  const bboxResult = Bun.spawnSync(
    ["pdftotext", "-f", "1", "-l", "1", "-bbox", path, "-"],
    { stdout: "pipe", stderr: "pipe" },
  );
  assert(bboxResult.exitCode === 0, `pdftotext failed for ${path}`);
  const bbox = decoder.decode(bboxResult.stdout);
  const first = bbox.match(
    /<word[^>]*yMin="([^"]+)"[^>]*>这是一份用于校准排版的语义样张/,
  )?.[1];
  assert(first, `${basename(path)}: body baseline sample`);
  const firstY = Number(first);
  const nextY = Math.min(
    ...[...bbox.matchAll(/<word[^>]*yMin="([^"]+)"/g)]
      .map((match) => Number(match[1]))
      .filter((value) => value > firstY + 0.5),
  );
  assert(Number.isFinite(nextY), `${basename(path)}: next body baseline`);
  const baseline = nextY - firstY;
  const targetBaseline = (theme.styles.body?.lineSpacing?.exactTwips ?? 0) / 20;
  assert(targetBaseline > 0, `${basename(path)}: body line spacing token`);
  assert(
    Math.abs(baseline - targetBaseline) < 0.2,
    `${basename(path)}: body baseline is ${baseline.toFixed(3)}pt`,
  );
}

const args = Bun.argv.slice(2);
const docxPaths = args.length
  ? args.map((path) => resolve(path))
  : [
      resolve(PROJECT_ROOT, "specimens/output/specimen-docx-python.docx"),
      resolve(PROJECT_ROOT, "specimens/output/specimen-docx-typescript.docx"),
    ];
const theme = (await Bun.file(
  resolve(PROJECT_ROOT, "theme/generated/docx-theme.json"),
).json()) as Theme;

for (const docxPath of docxPaths) {
  checkDocument(docxPath, theme);
  const pdfPath = docxPath.replace(/\.docx$/i, ".pdf");
  checkPdf(pdfPath);
}

console.log(`DOCX contract: ${checks} checks passed for ${docxPaths.length} files.`);
