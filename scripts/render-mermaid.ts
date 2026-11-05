import { resolve } from "node:path";

import { ensureMermaidAsset } from "../renderers/shared/mermaid";
import {
  DEFAULT_THEME_ID,
  loadTheme,
} from "../renderers/shared/theme";

const args = Bun.argv.slice(2);
let sourceFile: string | undefined;
let cacheDir: string | undefined;
let force = false;
let json = false;
let themeId = DEFAULT_THEME_ID;

for (let index = 0; index < args.length; index += 1) {
  const argument = args[index]!;
  if (argument === "--source-file") {
    sourceFile = args[index + 1];
    index += 1;
  } else if (argument.startsWith("--source-file=")) {
    sourceFile = argument.slice("--source-file=".length);
  } else if (argument === "--cache-dir") {
    cacheDir = args[index + 1];
    index += 1;
  } else if (argument.startsWith("--cache-dir=")) {
    cacheDir = argument.slice("--cache-dir=".length);
  } else if (argument === "--force") {
    force = true;
  } else if (argument === "--json") {
    json = true;
  } else if (argument === "--theme") {
    themeId = args[index + 1] ?? themeId;
    index += 1;
  } else if (argument.startsWith("--theme=")) {
    themeId = argument.slice("--theme=".length);
  } else if (argument === "--help" || argument === "-h") {
    console.log(
      "Usage: bun run scripts/render-mermaid.ts [--source-file <path>] [--cache-dir <dir>] [--theme <id>] [--force] [--json]",
    );
    process.exit(0);
  } else {
    console.error(`Unknown option: ${argument}`);
    process.exit(2);
  }
}

try {
  const source = sourceFile
    ? await Bun.file(resolve(sourceFile)).text()
    : await Bun.stdin.text();
  const asset = await ensureMermaidAsset(source, await loadTheme(themeId), {
    cacheDir: cacheDir ? resolve(cacheDir) : undefined,
    force,
  });
  if (json) {
    console.log(JSON.stringify(asset));
  } else {
    console.log(`SVG: ${asset.svgPath}`);
    console.log(`PNG: ${asset.pngPath}`);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
