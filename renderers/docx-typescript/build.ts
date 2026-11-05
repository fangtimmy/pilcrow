import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { DocumentBuilder } from "./src/builder";
import { convertToPdf } from "./src/pdf";

function usage(): never {
  console.error(
    "Usage: bun run renderers/docx-typescript/build.ts <specimen.ts> <output.docx> [--pdf] [--theme <id>]",
  );
  process.exit(2);
}

const args = Bun.argv.slice(2);
const pdf = args.includes("--pdf");
let themeId: string | undefined;
const positional: string[] = [];
for (let index = 0; index < args.length; index += 1) {
  const argument = args[index]!;
  if (argument === "--pdf") {
    continue;
  }
  if (argument === "--theme") {
    themeId = args[index + 1];
    index += 1;
    continue;
  }
  if (argument.startsWith("--theme=")) {
    themeId = argument.slice("--theme=".length);
    continue;
  }
  if (argument.startsWith("-")) {
    usage();
  }
  positional.push(argument);
}
if (positional.length !== 2) {
  usage();
}

const scriptPath = positional[0]!;
const outputPath = positional[1]!;
const module = (await import(
  pathToFileURL(resolve(scriptPath)).href
)) as {
  buildDocument?: (document: DocumentBuilder) => void | Promise<void>;
};
if (typeof module.buildDocument !== "function") {
  throw new Error(`${scriptPath} must export buildDocument(document)`);
}

const document = await DocumentBuilder.create(themeId);
await module.buildDocument(document);
const output = resolve(outputPath);
await mkdir(dirname(output), { recursive: true });
await document.save(output);
console.log(`DOCX: ${output}`);

if (pdf) {
  const pdfOutput = await convertToPdf(output);
  console.log(`PDF:  ${pdfOutput}`);
}
