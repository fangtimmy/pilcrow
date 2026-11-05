import { mkdir, rm } from "node:fs/promises";
import {
  basename,
  dirname,
  extname,
  relative,
  resolve,
} from "node:path";

import {
  figureBounds,
  formatMillimeters,
  splitLeadingFigureSizeAttributes,
  type FigureSizeRequest,
} from "../../core/figure-size";
import {
  getLumisHighlighter,
  highlightCodeWithHighlighter,
  resolveLumisLanguage,
  type HighlightedSegment,
} from "../../core/lumis";
import {
  ensureMermaidAsset,
  fitMermaidSize,
  mermaidSizeWarnings,
} from "../../core/mermaid";
import { resolveExecutable } from "../../core/executable";
import {
  availableThemeIds,
  DEFAULT_THEME_ID,
  generatedThemeTypstPath,
  loadTheme,
  outputBaseForTheme,
  type Theme,
} from "../../core/theme";

const projectRoot = resolve(import.meta.dir, "../..");
const typst = resolveExecutable({
  label: "Typst",
  env: "TYPST_BIN",
  commands: ["typst"],
});
const args = Bun.argv.slice(2);
let themeId = DEFAULT_THEME_ID;
const positional: string[] = [];
for (let index = 0; index < args.length; index += 1) {
  const argument = args[index]!;
  if (argument === "--theme") {
    themeId = args[index + 1] ?? themeId;
    index += 1;
  } else if (argument.startsWith("--theme=")) {
    themeId = argument.slice("--theme=".length);
  } else if (argument.startsWith("-")) {
    console.error(`Unknown option: ${argument}`);
    process.exit(2);
  } else {
    positional.push(argument);
  }
}

const inputArg = positional[0];

if (!inputArg) {
  console.error(
    "Usage: bun run build:typst <input.typ> [output.pdf] [--theme <id>]",
  );
  process.exit(1);
}

if (!(await availableThemeIds()).includes(themeId)) {
  console.error(`Unknown theme: ${themeId}`);
  process.exit(2);
}
const theme = await loadTheme(themeId);

const inputPath = resolve(inputArg);
if (!(await Bun.file(inputPath).exists())) {
  console.error(`Typst input not found: ${inputPath}`);
  process.exit(1);
}

const inputName = basename(inputPath, extname(inputPath));
const outputPath = resolve(
  positional[1] ??
    resolve(projectRoot, "outputs", `${outputBaseForTheme(inputName, themeId)}.pdf`),
);
await mkdir(dirname(outputPath), { recursive: true });

function typstRaw(
  theme: Theme,
  text: string,
  segment: HighlightedSegment,
): string {
  const literal = JSON.stringify(text);
  if (!segment.category) {
    return `#text(${literal})`;
  }

  const color = theme.syntaxHighlighting[segment.category];
  if (!color) {
    return `#text(${literal})`;
  }
  const options = [`fill: rgb("${color}")`];
  if (segment.category === "comment") {
    options.push('style: "italic"');
  }
  return `#text(${options.join(", ")}, ${literal})`;
}

function typstCodeBlock(
  theme: Theme,
  segments: HighlightedSegment[],
): string {
  const body: string[] = [];
  for (const segment of segments) {
    const lines = segment.text.split("\n");
    for (const [index, line] of lines.entries()) {
      if (index > 0) {
        body.push("#linebreak()");
      }
      if (line) {
        body.push(typstRaw(theme, line, segment));
      }
    }
  }
  return `#pilcrow-code-block[${body.join("")}]`;
}

function typstText(value: string): string {
  return value.replace(/([\\\[\]#*_$`<>@])/g, "\\$1");
}

async function transformMermaidBlocks(
  source: string,
  theme: Theme,
): Promise<string> {
  const pattern = /(^```mermaid(?:[ \t]+([^\r\n]*))?[ \t]*\r?\n)([\s\S]*?)(^```[ \t]*$)/gm;
  const output: string[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(source)) !== null) {
    output.push(source.slice(cursor, match.index));
    const info = splitLeadingFigureSizeAttributes(match[2] ?? "");
    const caption = info.rest || undefined;
    const diagramSource = (match[3] ?? "")
      .replaceAll("\r\n", "\n")
      .replace(/\n$/, "");
    const asset = await ensureMermaidAsset(diagramSource, theme);
    const bounds = figureBounds(theme);
    const size = fitMermaidSize(
      asset,
      info.size,
      bounds.maxWidthMm,
      bounds.maxHeightMm,
    );
    for (const warning of mermaidSizeWarnings(
      size,
      caption ?? `Mermaid ${asset.hash}`,
    )) {
      console.warn(warning);
    }
    const assetPath = `/${relative(projectRoot, asset.svgPath)}`;
    const captionArgument = caption
      ? `, caption: [${typstText(caption)}]`
      : "";
    output.push(
      `#pilcrow-figure(${JSON.stringify(assetPath)}, width: ${formatMillimeters(size.widthMm)}${captionArgument})`,
    );
    cursor = match.index + match[0].length;
  }

  output.push(source.slice(cursor));
  return output.join("");
}

function findBalancedEnd(source: string, start: number): number {
  const pairs: Record<string, string> = {
    "(": ")",
    "[": "]",
    "{": "}",
  };
  const stack: string[] = [];
  let quote: string | undefined;
  let escaped = false;

  for (let index = start; index < source.length; index += 1) {
    const character = source[index]!;
    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (character === "\\") {
        escaped = true;
      } else if (character === quote) {
        quote = undefined;
      }
      continue;
    }
    if (character === '"') {
      quote = character;
    } else if (pairs[character]) {
      stack.push(character);
    } else if ([")", "]", "}"].includes(character)) {
      const opening = stack.pop();
      if (!opening || pairs[opening] !== character) {
        throw new Error(`Mismatched ${opening ?? "opening"} and ${character}.`);
      }
      if (stack.length === 0) {
        return index;
      }
    }
  }
  throw new Error("Unclosed delimiter in Typst source.");
}

function skippedTypstRanges(source: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  const pattern = /^```[^\r\n]*\r?\n[\s\S]*?^```[ \t]*$/gm;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(source)) !== null) {
    ranges.push([match.index, match.index + match[0].length]);
  }
  return ranges;
}

function isInRanges(
  index: number,
  ranges: Array<[number, number]>,
): boolean {
  return ranges.some(([start, end]) => index >= start && index < end);
}

function splitTopLevelArguments(source: string): string[] {
  const args: string[] = [];
  const stack: string[] = [];
  const pairs: Record<string, string> = {
    "(": ")",
    "[": "]",
    "{": "}",
  };
  let quote: string | undefined;
  let escaped = false;
  let start = 0;

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index]!;
    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (character === "\\") {
        escaped = true;
      } else if (character === quote) {
        quote = undefined;
      }
      continue;
    }
    if (character === '"') {
      quote = character;
    } else if (pairs[character]) {
      stack.push(character);
    } else if ([")", "]", "}"].includes(character)) {
      const opening = stack.pop();
      if (!opening || pairs[opening] !== character) {
        throw new Error(`Mismatched ${opening ?? "opening"} and ${character}.`);
      }
    } else if (character === "," && stack.length === 0) {
      args.push(source.slice(start, index).trim());
      start = index + 1;
    }
  }
  args.push(source.slice(start).trim());
  return args;
}

function parseTypstMillimeters(value: string, label: string): number {
  const match = value.trim().match(/^(\d+(?:\.\d+)?)mm$/);
  if (!match) {
    throw new Error(`${label} must use an explicit millimeter value, such as 90mm.`);
  }
  return Number(match[1]);
}

function parseMermaidFileCall(body: string): {
  path: string;
  caption?: string;
  size: FigureSizeRequest;
} {
  const args = splitTopLevelArguments(body);
  const pathLiteral = args.shift();
  if (!pathLiteral || !/^"(?:[^"\\]|\\.)*"$/.test(pathLiteral)) {
    throw new Error(
      "pilcrow-mermaid expects a quoted .mmd path as its first argument.",
    );
  }
  const path = JSON.parse(pathLiteral) as string;
  const size: FigureSizeRequest = {};
  let caption: string | undefined;

  for (const argument of args) {
    if (!argument) {
      continue;
    }
    const separator = argument.indexOf(":");
    if (separator < 0) {
      throw new Error(`Unexpected pilcrow-mermaid argument: ${argument}`);
    }
    const key = argument.slice(0, separator).trim();
    const value = argument.slice(separator + 1).trim();
    if (key === "caption") {
      if (!value.startsWith("[") || findBalancedEnd(value, 0) !== value.length - 1) {
        throw new Error("pilcrow-mermaid caption must use Typst content brackets.");
      }
      caption = value.slice(1, -1);
    } else if (key === "width") {
      size.widthMm = parseTypstMillimeters(value, "pilcrow-mermaid width");
    } else if (key === "height") {
      size.heightMm = parseTypstMillimeters(value, "pilcrow-mermaid height");
    } else {
      throw new Error(`Unsupported pilcrow-mermaid argument: ${key}`);
    }
  }
  return { path, caption, size };
}

async function transformMermaidFiles(
  source: string,
  theme: Theme,
): Promise<string> {
  const pattern = /#pilcrow-mermaid\s*\(/g;
  const skipped = skippedTypstRanges(source);
  const output: string[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(source)) !== null) {
    if (isInRanges(match.index, skipped)) {
      continue;
    }
    const lineStart = source.lastIndexOf("\n", match.index) + 1;
    if (source.slice(lineStart, match.index).includes("//")) {
      continue;
    }
    const open = source.indexOf("(", match.index);
    const close = findBalancedEnd(source, open);
    const body = source.slice(open + 1, close);
    const call = parseMermaidFileCall(body);
    const diagramPath = resolve(dirname(inputPath), call.path);
    if (!(await Bun.file(diagramPath).exists())) {
      throw new Error(`Mermaid source not found: ${diagramPath}`);
    }
    const diagramSource = await Bun.file(diagramPath).text();
    const asset = await ensureMermaidAsset(diagramSource, theme);
    const bounds = figureBounds(theme);
    const size = fitMermaidSize(
      asset,
      call.size,
      bounds.maxWidthMm,
      bounds.maxHeightMm,
    );
    for (const warning of mermaidSizeWarnings(
      size,
      call.caption?.trim() || call.path,
    )) {
      console.warn(warning);
    }
    const assetPath = `/${relative(projectRoot, asset.svgPath)}`;
    const captionArgument = call.caption?.trim()
      ? `, caption: [${call.caption}]`
      : "";

    output.push(source.slice(cursor, match.index));
    output.push(
      `#pilcrow-figure(${JSON.stringify(assetPath)}, width: ${formatMillimeters(size.widthMm)}${captionArgument})`,
    );
    cursor = close + 1;
    pattern.lastIndex = close + 1;
  }

  output.push(source.slice(cursor));
  return output.join("");
}

async function transformCodeBlocks(
  source: string,
  theme: Theme,
): Promise<string> {
  const highlighter = await getLumisHighlighter();
  const pattern = /(^```([^\r\n`]*)\r?\n)([\s\S]*?)(^```[ \t]*$)/gm;
  const output: string[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(source)) !== null) {
    const prefix = source.slice(cursor, match.index);
    const language = match[2]?.trim().split(/\s+/, 1)[0];
    output.push(prefix);
    if (!resolveLumisLanguage(highlighter, language)) {
      output.push(match[0]);
    } else {
      const code = (match[3] ?? "")
        .replaceAll("\r\n", "\n")
        .replace(/\n$/, "");
      output.push(typstCodeBlock(
        theme,
        highlightCodeWithHighlighter(theme, highlighter, code, language),
      ));
    }
    cursor = match.index + match[0].length;
  }

  output.push(source.slice(cursor));
  return output.join("");
}

const source = await Bun.file(inputPath).text();
const transformedSource = await transformCodeBlocks(
  await transformMermaidFiles(
    await transformMermaidBlocks(source, theme),
    theme,
  ),
  theme,
);
let compilePath = inputPath;
let temporaryPath: string | undefined;

if (transformedSource !== source) {
  temporaryPath = resolve(
    dirname(inputPath),
    `.pilcrow-build-${inputName}-${process.pid}.typ`,
  );
  await Bun.write(temporaryPath, transformedSource);
  compilePath = temporaryPath;
}

let exitCode = 1;
try {
  const proc = Bun.spawn(
    [
      typst,
      "compile",
      "--root",
      projectRoot,
      "--input",
      `pilcrow-theme=/${relative(projectRoot, generatedThemeTypstPath(themeId))}`,
      compilePath,
      outputPath,
    ],
    {
      cwd: projectRoot,
      stdout: "inherit",
      stderr: "inherit",
    },
  );
  exitCode = await proc.exited;
} finally {
  if (temporaryPath) {
    await rm(temporaryPath, { force: true });
  }
}

if (exitCode !== 0) {
  process.exit(exitCode);
}

console.log(`PDF: ${outputPath}`);
