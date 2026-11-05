import { basename, extname, join, resolve } from "node:path";
import { buildMarkdownDocument } from "./render";
import {
  DEFAULT_THEME_ID,
  outputBaseForTheme,
} from "../../shared/theme";

const PROJECT_ROOT = resolve(import.meta.dir, "../../..");
const args = Bun.argv.slice(2);
const positional: string[] = [];
let htmlOnly = false;
let chromePath: string | undefined;
let themeId = DEFAULT_THEME_ID;

for (let index = 0; index < args.length; index += 1) {
  const argument = args[index]!;
  if (argument === "--html-only") {
    htmlOnly = true;
  } else if (argument === "--chrome") {
    chromePath = args[index + 1];
    index += 1;
  } else if (argument.startsWith("--chrome=")) {
    chromePath = argument.slice("--chrome=".length);
  } else if (argument === "--theme") {
    themeId = args[index + 1] ?? themeId;
    index += 1;
  } else if (argument.startsWith("--theme=")) {
    themeId = argument.slice("--theme=".length);
  } else if (argument === "--help" || argument === "-h") {
    console.log("Usage: bun run markdown:build <input.md> [output-base] [--theme <id>] [--html-only] [--chrome <path>]");
    process.exit(0);
  } else if (argument.startsWith("-")) {
    console.error(`Unknown option: ${argument}`);
    process.exit(2);
  } else {
    positional.push(argument);
  }
}

const input = positional[0];
if (!input) {
  console.error("Usage: bun run markdown:build <input.md> [output-base] [--theme <id>] [--html-only] [--chrome <path>]");
  process.exit(2);
}

const defaultName = basename(input, extname(input));
let outputBase = positional[1] ??
  join(PROJECT_ROOT, "outputs", outputBaseForTheme(defaultName, themeId));
if (outputBase.endsWith(".html") || outputBase.endsWith(".pdf")) {
  outputBase = outputBase.slice(0, -extname(outputBase).length);
}

const result = await buildMarkdownDocument(input, outputBase, {
  themeId,
  htmlOnly,
  chromePath,
});

console.log(`HTML: ${result.htmlPath}`);
if (result.pdfPath) {
  console.log(`PDF:  ${result.pdfPath}`);
}
