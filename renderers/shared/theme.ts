import { readdir } from "node:fs/promises";
import { join, resolve } from "node:path";

import Ajv2020 from "ajv/dist/2020";
import type { ErrorObject, ValidateFunction } from "ajv";

export const PROJECT_ROOT = resolve(import.meta.dir, "../..");
export const THEMES_DIR = join(PROJECT_ROOT, "themes");
export const SCHEMA_PATH = join(THEMES_DIR, "theme.schema.json");
export const GENERATED_DIR = join(THEMES_DIR, "generated");
export const DEFAULT_THEME_ID = "plain-office-cn";

export type Alignment = "left" | "center" | "justify";
export type FontTarget = "css" | "typst";
export type SyntaxCategory =
  | "comment"
  | "keyword"
  | "string"
  | "number"
  | "function"
  | "type"
  | "property"
  | "meta";

export type SyntaxScopes = Record<SyntaxCategory, string[]>;

export interface FontFamilyConfig {
  label: string;
  fontconfigNames: string[];
  typstNames: string[];
  cssAlias?: string;
  cssFaces?: Array<{
    weight: number;
    style: "normal" | "italic";
    postScriptName: string;
    sources: string[];
  }>;
  cssStack: string[];
  typstStack: string[];
  docxName: string;
}

export interface FontRoleConfig {
  latin: string;
  cjk: string;
  generic: "serif" | "sans-serif" | "monospace";
}

interface TextStyleBase {
  font: string;
  sizePt: number;
  lineHeight: number;
  spaceBeforePt: number;
  spaceAfterPt: number;
  align: Alignment;
  weight: number;
  firstLineIndentEm: number;
  leftIndentEm?: number;
  paddingLeftEm?: number;
  borderWidthPt?: number;
  borderColor?: string;
}

export type TextStyleConfig = TextStyleBase;

export type BlockStyleConfig = Omit<
  TextStyleBase,
  "borderWidthPt" | "borderColor"
> & {
  background: string;
  borderWidthPt: number;
  borderColor: string;
  paddingTopPt: number;
  paddingRightPt: number;
  paddingBottomPt: number;
  paddingLeftPt: number;
};

export interface TableStyleConfig {
  font: string;
  sizePt: number;
  lineHeight: number;
  spaceBeforePt: number;
  spaceAfterPt: number;
  align: Alignment;
  weight: number;
  firstLineIndentEm: number;
  headerWeight: number;
  borderTopPt: number;
  borderHeaderPt: number;
  borderBottomPt: number;
  borderColor: string;
  cellPaddingPt: number;
}

export interface CharacterStyleConfig {
  font?: string;
  sizePt?: number;
  weight?: number;
  color: string;
  background?: string;
  underline?: boolean;
}

export interface Theme {
  $schema: string;
  version: 1;
  page: {
    widthMm: number;
    heightMm: number;
    marginsMm: {
      top: number;
      right: number;
      bottom: number;
      left: number;
    };
  };
  colors: Record<string, string>;
  syntaxHighlighting: Record<SyntaxCategory, string>;
  syntaxScopes: SyntaxScopes;
  fontFamilies: Record<string, FontFamilyConfig>;
  fontRoles: Record<string, FontRoleConfig>;
  typography: {
    title: TextStyleConfig;
    subtitle: TextStyleConfig;
    h1: TextStyleConfig;
    h2: TextStyleConfig;
    h3: TextStyleConfig;
    h4: TextStyleConfig;
    body: TextStyleConfig;
    list: TextStyleConfig;
    quote: TextStyleConfig;
    inlineCode: CharacterStyleConfig;
    codeBlock: BlockStyleConfig;
    table: TableStyleConfig;
    caption: TextStyleConfig;
    link: CharacterStyleConfig;
    rule: {
      widthPt: number;
      color: string;
      spaceBeforePt: number;
      spaceAfterPt: number;
    };
    image: {
      align: Alignment;
      maxWidthPercent: number;
      spaceBeforePt: number;
      spaceAfterPt: number;
    };
    math: {
      displayAlign: Alignment;
      spaceBeforePt: number;
      spaceAfterPt: number;
    };
  };
  typstAdapter: {
    imageMaxHeightMm: number;
    listIndentPt: number;
    headingAbovePt: [number, number, number, number];
    headingBelowPt: [number, number, number, number];
    quoteAbovePt: number;
    codeAbovePt: number;
    listAbovePt: number;
    titleBelowPt: number;
    subtitleBelowPt: number;
    metaBelowPt: number;
  };
  docx: {
    language: {
      latin: string;
      eastAsia: string;
    };
    styleIds: Record<string, string>;
  };
}

let validatorPromise: Promise<ValidateFunction> | undefined;

function sourcePathForTheme(themeId: string): string {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(themeId)) {
    throw new Error(`Invalid theme id: ${themeId}`);
  }
  return join(THEMES_DIR, `${themeId}.json`);
}

export function generatedThemeDir(themeId: string): string {
  return join(GENERATED_DIR, themeId);
}

export function generatedThemeCssPath(themeId: string): string {
  return join(generatedThemeDir(themeId), "theme.css");
}

export function generatedThemeTypstPath(themeId: string): string {
  return join(generatedThemeDir(themeId), "theme.typ");
}

export function outputBaseForTheme(base: string, themeId: string): string {
  return themeId === DEFAULT_THEME_ID ? base : `${base}-${themeId}`;
}

export async function availableThemeIds(): Promise<string[]> {
  const entries = await readdir(THEMES_DIR, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .map((entry) => entry.name.slice(0, -".json".length))
    .filter((id) => id !== "theme.schema")
    .sort();
}

function formatValidationErrors(errors: ErrorObject[] | null | undefined): string {
  return (errors ?? [])
    .map((error) => `${error.instancePath || "/"} ${error.message ?? "is invalid"}`)
    .join("; ");
}

async function getValidator(): Promise<ValidateFunction> {
  validatorPromise ??= (async () => {
    const ajv = new Ajv2020({ allErrors: true, strict: false });
    return ajv.compile(await Bun.file(SCHEMA_PATH).json());
  })();
  return validatorPromise;
}

function requireFontRole(theme: Theme, roleId: string, label: string): void {
  if (!(roleId in theme.fontRoles)) {
    throw new Error(`${label} references unknown font role: ${roleId}`);
  }
}

function requireColor(theme: Theme, colorId: string, label: string): void {
  if (!(colorId in theme.colors)) {
    throw new Error(`${label} references unknown color: ${colorId}`);
  }
}

function validateReferences(theme: Theme): void {
  for (const [roleId, role] of Object.entries(theme.fontRoles)) {
    for (const familyId of [role.latin, role.cjk]) {
      if (!(familyId in theme.fontFamilies)) {
        throw new Error(
          `fontRoles.${roleId} references unknown font family: ${familyId}`,
        );
      }
    }
  }

  for (const [familyId, family] of Object.entries(theme.fontFamilies)) {
    if ((family.cssAlias === undefined) !== (family.cssFaces === undefined)) {
      throw new Error(
        `fontFamilies.${familyId} must define cssAlias and cssFaces together`,
      );
    }
  }

  for (const [key, style] of Object.entries(theme.typography)) {
    if ("font" in style && style.font) {
      requireFontRole(theme, style.font, `typography.${key}.font`);
    }
    if ("color" in style) {
      requireColor(theme, style.color, `typography.${key}.color`);
    }
    if ("background" in style && style.background) {
      requireColor(theme, style.background, `typography.${key}.background`);
    }
    if ("borderColor" in style && style.borderColor) {
      requireColor(theme, style.borderColor, `typography.${key}.borderColor`);
    }
  }

  const seenScopes = new Set<string>();
  for (const scopes of Object.values(theme.syntaxScopes)) {
    for (const scope of scopes) {
      if (seenScopes.has(scope)) {
        throw new Error(`syntaxScopes contains duplicate scope: ${scope}`);
      }
      seenScopes.add(scope);
    }
  }
}

export async function validateTheme(value: unknown): Promise<Theme> {
  const validate = await getValidator();
  if (!validate(value)) {
    throw new Error(
      `Theme schema validation failed: ${formatValidationErrors(validate.errors)}`,
    );
  }
  const theme = value as Theme;
  validateReferences(theme);
  return theme;
}

export async function loadTheme(themeId = DEFAULT_THEME_ID): Promise<Theme> {
  const path = sourcePathForTheme(themeId);
  let parsed: unknown;
  try {
    parsed = await Bun.file(path).json();
  } catch (error) {
    throw new Error(`Unable to read theme JSON at ${path}: ${String(error)}`);
  }
  return validateTheme(parsed);
}

export function fontStack(
  theme: Theme,
  roleId: string,
  target: FontTarget,
): string[] {
  const role = theme.fontRoles[roleId];
  if (!role) {
    throw new Error(`Unknown font role: ${roleId}`);
  }

  const latin = theme.fontFamilies[role.latin];
  const cjk = theme.fontFamilies[role.cjk];
  if (!latin || !cjk) {
    throw new Error(`Font role ${roleId} references a missing family`);
  }

  const stack = target === "css"
    ? [...latin.cssStack, ...cjk.cssStack]
    : [...latin.typstStack, ...cjk.typstStack];
  const unique = [...new Set(stack)];

  if (target === "css" && !unique.includes(role.generic)) {
    unique.push(role.generic);
  }

  return unique;
}

export function docxFonts(theme: Theme, roleId: string): {
  latin: string;
  eastAsia: string;
} {
  const role = theme.fontRoles[roleId];
  if (!role) {
    throw new Error(`Unknown font role: ${roleId}`);
  }

  return {
    latin: theme.fontFamilies[role.latin]!.docxName,
    eastAsia: theme.fontFamilies[role.cjk]!.docxName,
  };
}

export function resolveColor(theme: Theme, key: string): string {
  const color = theme.colors[key];
  if (!color) {
    throw new Error(`Unknown color token: ${key}`);
  }
  return color;
}

export function round(value: number, precision = 2): number {
  const factor = 10 ** precision;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function formatNumber(value: number): string {
  return String(round(value, 3));
}

export function ptToTwips(value: number): number {
  return Math.round(value * 20);
}

export function mmToTwips(value: number): number {
  return Math.round((value / 25.4) * 1440);
}

export function ptToHalfPoints(value: number): number {
  return Math.round(value * 2);
}

export function emToPt(valueEm: number, sizePt: number): number {
  return valueEm * sizePt;
}

export function baselinePt(sizePt: number, lineHeight: number): number {
  return sizePt * lineHeight;
}
