import { mkdir } from "node:fs/promises";
import { basename, dirname, extname, resolve } from "node:path";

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

const proc = Bun.spawn(
  [
    "typst",
    "compile",
    "--root",
    projectRoot,
    inputPath,
    outputPath,
  ],
  {
    cwd: projectRoot,
    stdout: "inherit",
    stderr: "inherit",
  },
);

const exitCode = await proc.exited;
if (exitCode !== 0) {
  process.exit(exitCode);
}

console.log(`PDF: ${outputPath}`);
