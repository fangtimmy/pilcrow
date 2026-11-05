import { FONT_FAMILIES, type FontFamilyConfig } from "../../core/fonts";
import type { Theme } from "../../core/theme";
import { assert, run } from "./harness";

function normalize(value: string): string {
  return value
    .replace(/^[A-Z]{6}\+/, "")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

function embeddedPdfFontNames(path: string): string[] {
  return run(["pdffonts", path])
    .split("\n")
    .slice(2)
    .map((line) => line.trim().split(/\s+/))
    .filter((columns) => columns.length >= 5 && columns.at(-5) === "yes")
    .map((columns) => columns[0]!);
}

function familyNames(family: FontFamilyConfig): string[] {
  return [
    family.label,
    ...family.fontconfigNames,
    ...family.typstNames,
    family.docxName,
    ...family.cssStack,
    ...(family.cssFaces?.flatMap((face) => face.sources) ?? []),
  ];
}

function familyIsEmbedded(
  pdfNames: string[],
  family: FontFamilyConfig,
): boolean {
  const candidates = familyNames(family).map(normalize);
  return pdfNames.some((name) => {
    const embedded = normalize(name);
    return candidates.some(
      (candidate) => embedded.includes(candidate) || candidate.includes(embedded),
    );
  });
}

export function assertPdfFonts(path: string, theme: Theme): void {
  const embedded = embeddedPdfFontNames(path);
  for (const [roleId, role] of Object.entries(theme.fontRoles)) {
    for (const familyId of [role.latin, role.cjk]) {
      const family = FONT_FAMILIES[familyId];
      assert(
        family !== undefined && familyIsEmbedded(embedded, family),
        `${path}: ${roleId} font ${familyId} is not embedded; found ${embedded.join(", ") || "none"}`,
      );
    }
  }
}
