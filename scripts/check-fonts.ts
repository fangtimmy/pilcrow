import { loadTheme } from "./theme";
import { resolveExecutable } from "../renderers/shared/executable";

const strict = Bun.argv.includes("--strict");

function normalize(value: string): string {
  return value.trim().toLocaleLowerCase();
}

function run(command: string[]): string {
  const result = Bun.spawnSync({
    cmd: command,
    stdout: "pipe",
    stderr: "pipe",
  });

  if (result.exitCode !== 0) {
    throw new Error(
      `${command.join(" ")} failed: ${result.stderr.toString().trim()}`,
    );
  }

  return result.stdout.toString();
}

function parseFontconfig(output: string): Map<string, Set<string>> {
  const families = new Map<string, Set<string>>();

  for (const line of output.split("\n")) {
    if (!line.trim()) {
      continue;
    }
    const [familyField = "", file = ""] = line.split("\t");
    for (const family of familyField.split(",")) {
      const key = normalize(family);
      if (!key) {
        continue;
      }
      const files = families.get(key) ?? new Set<string>();
      if (file) {
        files.add(file);
      }
      families.set(key, files);
    }
  }

  return families;
}

function parseTypstFonts(output: string): Set<string> {
  const families = new Set<string>();
  for (const line of output.split("\n")) {
    if (line && !line.startsWith(" ") && !line.startsWith("#")) {
      families.add(line.trim());
    }
  }
  return families;
}

function matchedFace(
  command: string,
  family: string,
  weight: "regular" | "bold",
): string {
  const output = run([
    command,
    "-f",
    "%{family}\t%{style}\t%{file}",
    `${family}:weight=${weight}`,
  ]).trim();
  const [, style = "", file = ""] = output.split("\t");
  return `${style.split(",")[0]} ${file}`.trim();
}

async function main(): Promise<void> {
  const theme = await loadTheme();
  const fcList = resolveExecutable({
    label: "fontconfig",
    env: "FC_LIST_BIN",
    commands: ["fc-list"],
  });
  const fcMatch = resolveExecutable({
    label: "fontconfig",
    env: "FC_MATCH_BIN",
    commands: ["fc-match"],
  });
  const typstCommand = resolveExecutable({
    label: "Typst",
    env: "TYPST_BIN",
    commands: ["typst"],
  });
  let fontconfig: Map<string, Set<string>>;
  let typst: Set<string>;

  try {
    fontconfig = parseFontconfig(
      run([fcList, "--format", "%{family}\t%{file}\n"]),
    );
    typst = parseTypstFonts(run([typstCommand, "fonts", "--variants"]));
  } catch (error) {
    console.error(String(error));
    console.error("Font checking requires `fc-list` and `typst` on PATH.");
    process.exitCode = 1;
    return;
  }

  const missing: string[] = [];

  for (const [id, family] of Object.entries(theme.fontFamilies)) {
    const fontconfigName = family.fontconfigNames.find((name) =>
      fontconfig.has(normalize(name))
    );
    const typstName = family.typstNames.find((name) => typst.has(name));

    if (!fontconfigName || !typstName) {
      const detail = [
        !fontconfigName ? "fontconfig" : null,
        !typstName ? "typst" : null,
      ].filter(Boolean).join(", ");
      const message = `${id} (${family.label}) missing from ${detail}`;
      console.log(`[missing] ${message}`);
      if (family.required) {
        missing.push(message);
      }
      continue;
    }

    const files = fontconfig.get(normalize(fontconfigName)) ?? new Set<string>();
    const regularFace = matchedFace(fcMatch, fontconfigName, "regular");
    const boldFace = matchedFace(fcMatch, fontconfigName, "bold");
    console.log(
      `[ok] ${id}: fontconfig=${fontconfigName} (${files.size} faces), typst=${typstName}`,
    );
    console.log(`     regular: ${regularFace}`);
    console.log(`     bold:    ${boldFace}`);
  }

  if (missing.length > 0) {
    console.error(`\n${missing.length} required font mapping(s) are unavailable.`);
    if (strict) {
      process.exitCode = 1;
    }
    return;
  }

  console.log(`\nAll ${Object.keys(theme.fontFamilies).length} font mappings are available.`);
}

await main();
