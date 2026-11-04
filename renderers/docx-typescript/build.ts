import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { DocumentBuilder } from "./src/builder";
import { convertToPdf } from "./src/pdf";

function usage(): never {
  console.error(
    "Usage: bun run renderers/docx-typescript/build.ts <specimen.ts> <output.docx> [--pdf]",
  );
  process.exit(2);
}

const args = Bun.argv.slice(2);
const pdf = args.includes("--pdf");
const positional = args.filter((argument) => argument !== "--pdf");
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

const document = await DocumentBuilder.create();
await module.buildDocument(document);
const output = resolve(outputPath);
await mkdir(dirname(output), { recursive: true });
await document.save(output);
console.log(`DOCX: ${output}`);

if (pdf) {
  const pdfOutput = await convertToPdf(output);
  console.log(`PDF:  ${pdfOutput}`);
}
