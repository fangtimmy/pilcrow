import { mkdir, rm } from "node:fs/promises";
import { basename, dirname, extname, resolve } from "node:path";

import {
  getLumisHighlighter,
  highlightCodeWithHighlighter,
  LUMIS_THEME,
  resolveLumisLanguage,
  type HighlightedSegment,
} from "../renderers/shared/lumis";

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
const transformedSource = await transformCodeBlocks(source);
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
