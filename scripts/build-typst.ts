import { mkdir, rm } from "node:fs/promises";
import {
  basename,
  dirname,
  extname,
  relative,
  resolve,
} from "node:path";

import {
  getLumisHighlighter,
  highlightCodeWithHighlighter,
  LUMIS_THEME,
  resolveLumisLanguage,
  type HighlightedSegment,
} from "../renderers/shared/lumis";
import {
  ensureMermaidAsset,
  fitMermaidSize,
} from "../renderers/shared/mermaid";

const projectRoot = resolve(import.meta.dir, "..");
const inputArg = Bun.argv[2];

if (!inputArg) {
  console.error(
    "Usage: bun run typst:build <input.typ> [output.pdf]",
  );
  process.exit(1);
}

const inputPath = resolve(inputArg);
if (!(await Bun.file(inputPath).exists())) {
  console.error(`Typst input not found: ${inputPath}`);
  process.exit(1);
}

const inputName = basename(inputPath, extname(inputPath));
const outputPath = resolve(
  Bun.argv[3] ?? resolve(projectRoot, "outputs", `${inputName}.pdf`),
);
await mkdir(dirname(outputPath), { recursive: true });

function typstRaw(text: string, segment: HighlightedSegment): string {
  const literal = JSON.stringify(text);
  if (!segment.category) {
    return `#text(${literal})`;
  }

  const style = LUMIS_THEME.highlights[segment.category];
  if (!style?.fg) {
    return `#text(${literal})`;
  }
  const options = [`fill: rgb("${style.fg}")`];
  if (style.italic) {
    options.push('style: "italic"');
  }
  if (style.bold) {
    options.push('weight: "bold"');
  }
  return `#text(${options.join(", ")}, ${literal})`;
}

function typstCodeBlock(segments: HighlightedSegment[]): string {
  const body: string[] = [];
  for (const segment of segments) {
    const lines = segment.text.split("\n");
    for (const [index, line] of lines.entries()) {
      if (index > 0) {
        body.push("#linebreak()");
      }
      if (line) {
        body.push(typstRaw(line, segment));
      }
    }
  }
  return `#flow-code-block[${body.join("")}]`;
}

function typstText(value: string): string {
  return value.replace(/([\\\[\]#*_$`<>@])/g, "\\$1");
}

function typstLengthMm(value: number): string {
  return `${Number(value.toFixed(3))}mm`;
}

async function transformMermaidBlocks(source: string): Promise<string> {
  const pattern = /(^```mermaid(?:[ \t]+([^\r\n]*))?[ \t]*\r?\n)([\s\S]*?)(^```[ \t]*$)/gm;
  const output: string[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(source)) !== null) {
    output.push(source.slice(cursor, match.index));
    const caption = match[2]?.trim();
    const diagramSource = (match[3] ?? "")
      .replaceAll("\r\n", "\n")
      .replace(/\n$/, "");
    const asset = await ensureMermaidAsset(diagramSource);
    const size = fitMermaidSize(asset);
    const assetPath = `/${relative(projectRoot, asset.svgPath)}`;
    const captionArgument = caption
      ? `, caption: [${typstText(caption)}]`
      : "";
    output.push(
      `#flow-figure(${JSON.stringify(assetPath)}, width: ${typstLengthMm(size.widthMm)}${captionArgument})`,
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

function parseMermaidFileCall(body: string): {
  path: string;
  caption?: string;
} {
  const pathMatch = body.match(/^\s*("(?:[^"\\]|\\.)*")\s*/);
  if (!pathMatch) {
    throw new Error(
      "flow-mermaid expects a quoted .mmd path as its first argument.",
    );
  }
  const path = JSON.parse(pathMatch[1]!) as string;
  let rest = body.slice(pathMatch[0].length).trim();
  if (!rest) {
    return { path };
  }
  if (!rest.startsWith(",")) {
    throw new Error("flow-mermaid arguments must be comma-separated.");
  }
  rest = rest.slice(1).trim();
  if (!rest.startsWith("caption:")) {
    throw new Error(
      "flow-mermaid only supports an optional caption: argument.",
    );
  }
  const captionStart = rest.indexOf("[", "caption:".length);
  if (captionStart < 0) {
    throw new Error("flow-mermaid caption must use Typst content brackets.");
  }
  const captionEnd = findBalancedEnd(rest, captionStart);
  const trailing = rest.slice(captionEnd + 1).replace(/^[\s,]*/, "");
  if (trailing) {
    throw new Error(`Unexpected flow-mermaid arguments: ${trailing}`);
  }
  return {
    path,
    caption: rest.slice(captionStart + 1, captionEnd),
  };
}

async function transformMermaidFiles(source: string): Promise<string> {
  const pattern = /#flow-mermaid\s*\(/g;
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
    const asset = await ensureMermaidAsset(diagramSource);
    const size = fitMermaidSize(asset);
    const assetPath = `/${relative(projectRoot, asset.svgPath)}`;
    const captionArgument = call.caption?.trim()
      ? `, caption: [${call.caption}]`
      : "";

    output.push(source.slice(cursor, match.index));
    output.push(
      `#flow-figure(${JSON.stringify(assetPath)}, width: ${typstLengthMm(size.widthMm)}${captionArgument})`,
    );
    cursor = close + 1;
    pattern.lastIndex = close + 1;
  }

  output.push(source.slice(cursor));
  return output.join("");
}

async function transformCodeBlocks(source: string): Promise<string> {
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
        highlightCodeWithHighlighter(highlighter, code, language),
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
    await transformMermaidBlocks(source),
  ),
);
let compilePath = inputPath;
let temporaryPath: string | undefined;

if (transformedSource !== source) {
  temporaryPath = resolve(
    dirname(inputPath),
    `.flow-build-${inputName}-${process.pid}.typ`,
  );
  await Bun.write(temporaryPath, transformedSource);
  compilePath = temporaryPath;
}

let exitCode = 1;
try {
  const proc = Bun.spawn(
    [
      "typst",
      "compile",
      "--root",
      projectRoot,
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
