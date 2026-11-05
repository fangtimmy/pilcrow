import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, extname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { resolveExecutable } from "../../shared/executable";

function findSoffice(): string {
  return resolveExecutable({
    label: "LibreOffice",
    env: "SOFFICE_BIN",
    commands: ["soffice", "libreoffice"],
  });
}

export async function convertToPdf(
  docxPath: string,
  outputDir?: string,
): Promise<string> {
  const source = resolve(docxPath);
  const targetDir = resolve(outputDir ?? dirname(source));
  const profile = await mkdtemp(resolve(tmpdir(), "pilcrow-docx-profile-"));

  try {
    const command = [
      findSoffice(),
      `-env:UserInstallation=${pathToFileURL(profile).href}`,
      "--headless",
      "--convert-to",
      "pdf",
      "--outdir",
      targetDir,
      source,
    ];
    const process = Bun.spawn(command, {
      stdout: "inherit",
      stderr: "inherit",
    });
    const exitCode = await process.exited;
    if (exitCode !== 0) {
      throw new Error(`LibreOffice exited with status ${exitCode}`);
    }
  } finally {
    await rm(profile, { recursive: true, force: true });
  }

  const output = resolve(targetDir, `${basename(source, extname(source))}.pdf`);
  if (!existsSync(output)) {
    throw new Error(`LibreOffice did not produce ${output}`);
  }
  return output;
}
