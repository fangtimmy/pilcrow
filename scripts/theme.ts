import { join } from "node:path";

export const PROJECT_ROOT = join(import.meta.dir, "..");
export const THEME_PATH = join(PROJECT_ROOT, "theme", "theme.json");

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
  required: boolean;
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

export interface TextStyleConfig {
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

export interface BlockStyleConfig {
  font: string;
  sizePt: number;
  lineHeight: number;
  spaceBeforePt: number;
  spaceAfterPt: number;
  align: Alignment;
  weight: number;
  firstLineIndentEm: number;
  background?: string;
  borderWidthPt?: number;
  borderColor?: string;
  paddingTopPt?: number;
  paddingRightPt?: number;
  paddingBottomPt?: number;
  paddingLeftPt?: number;
}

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
  underline?: boolean;
}

export interface Theme {
  $schema: string;
  name: string;
  version: 1;
  page: {
    size: "A4";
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
  docx: {
    language: {
      latin: string;
      eastAsia: string;
    };
    styleIds: Record<string, string>;
    captionPlacement: {
      table: "above";
      figure: "below";
    };
    mathSupport: "best-effort" | "unsupported";
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new Error(`${label} must be an object`);
  }
  return value;
}

function requireString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${label} must be a non-empty string`);
  }
  return value;
}

function requireNumber(
  value: unknown,
  label: string,
  options: { allowZero?: boolean } = {},
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${label} must be a finite number`);
  }
  if (options.allowZero ? value < 0 : value <= 0) {
    throw new Error(`${label} must be ${options.allowZero ? "non-negative" : "positive"}`);
  }
  return value;
}

function requireStringArray(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(`${label} must be a non-empty array`);
  }
  return value.map((item, index) => requireString(item, `${label}[${index}]`));
}

function validateTextStyle(
  theme: Theme,
  key: keyof Theme["typography"],
  value: unknown,
): void {
  const style = requireRecord(value, `typography.${key}`);
  const font = requireString(style.font, `typography.${key}.font`);

  if (!(font in theme.fontRoles)) {
    throw new Error(`typography.${key}.font references unknown role: ${font}`);
  }

  requireNumber(style.sizePt, `typography.${key}.sizePt`);
  requireNumber(style.lineHeight, `typography.${key}.lineHeight`);
  requireNumber(style.spaceBeforePt, `typography.${key}.spaceBeforePt`, {
    allowZero: true,
  });
  requireNumber(style.spaceAfterPt, `typography.${key}.spaceAfterPt`, {
    allowZero: true,
  });
  requireNumber(style.weight, `typography.${key}.weight`);
  requireNumber(style.firstLineIndentEm, `typography.${key}.firstLineIndentEm`, {
    allowZero: true,
  });

  if (!["left", "center", "justify"].includes(String(style.align))) {
    throw new Error(`typography.${key}.align is invalid`);
  }
}

export function validateTheme(value: unknown): asserts value is Theme {
  const root = requireRecord(value, "theme");

  if (root.version !== 1) {
    throw new Error("theme.version must be 1");
  }

  requireString(root.name, "theme.name");
  const page = requireRecord(root.page, "theme.page");
  if (page.size !== "A4") {
    throw new Error("theme.page.size must be A4");
  }
  requireNumber(page.widthMm, "theme.page.widthMm");
  requireNumber(page.heightMm, "theme.page.heightMm");

  const margins = requireRecord(page.marginsMm, "theme.page.marginsMm");
  for (const side of ["top", "right", "bottom", "left"] as const) {
    requireNumber(margins[side], `theme.page.marginsMm.${side}`, {
      allowZero: true,
    });
  }

  const colors = requireRecord(root.colors, "theme.colors");
  for (const [name, color] of Object.entries(colors)) {
    if (!/^#[0-9A-Fa-f]{6}$/.test(requireString(color, `theme.colors.${name}`))) {
      throw new Error(`theme.colors.${name} must be a six-digit hex color`);
    }
  }

  const syntax = requireRecord(
    root.syntaxHighlighting,
    "theme.syntaxHighlighting",
  );
  for (const category of [
    "comment",
    "keyword",
    "string",
    "number",
    "function",
    "type",
    "property",
    "meta",
  ] as const) {
    const color = requireString(
      syntax[category],
      `theme.syntaxHighlighting.${category}`,
    );
    if (!/^#[0-9A-Fa-f]{6}$/.test(color)) {
      throw new Error(
        `theme.syntaxHighlighting.${category} must be a six-digit hex color`,
      );
    }
  }

  const syntaxScopes = requireRecord(root.syntaxScopes, "theme.syntaxScopes");
  const seenScopes = new Set<string>();
  for (const category of [
    "comment",
    "keyword",
    "string",
    "number",
    "function",
    "type",
    "property",
    "meta",
  ] as const) {
    const scopes = requireStringArray(
      syntaxScopes[category],
      `theme.syntaxScopes.${category}`,
    );
    for (const scope of scopes) {
      if (seenScopes.has(scope)) {
        throw new Error(`theme.syntaxScopes contains duplicate scope: ${scope}`);
      }
      seenScopes.add(scope);
    }
  }

  const families = requireRecord(root.fontFamilies, "theme.fontFamilies");
  for (const [id, rawFamily] of Object.entries(families)) {
    const family = requireRecord(rawFamily, `theme.fontFamilies.${id}`);
    requireString(family.label, `theme.fontFamilies.${id}.label`);
    requireStringArray(family.fontconfigNames, `theme.fontFamilies.${id}.fontconfigNames`);
    requireStringArray(family.typstNames, `theme.fontFamilies.${id}.typstNames`);
    requireStringArray(family.cssStack, `theme.fontFamilies.${id}.cssStack`);
    requireStringArray(family.typstStack, `theme.fontFamilies.${id}.typstStack`);
    requireString(family.docxName, `theme.fontFamilies.${id}.docxName`);

    if (typeof family.required !== "boolean") {
      throw new Error(`theme.fontFamilies.${id}.required must be a boolean`);
    }

    if (family.cssAlias !== undefined || family.cssFaces !== undefined) {
      requireString(family.cssAlias, `theme.fontFamilies.${id}.cssAlias`);
      if (!Array.isArray(family.cssFaces) || family.cssFaces.length === 0) {
        throw new Error(`theme.fontFamilies.${id}.cssFaces must be a non-empty array`);
      }
      for (const [index, rawFace] of family.cssFaces.entries()) {
        const face = requireRecord(rawFace, `theme.fontFamilies.${id}.cssFaces[${index}]`);
        requireNumber(face.weight, `theme.fontFamilies.${id}.cssFaces[${index}].weight`);
        if (!["normal", "italic"].includes(String(face.style))) {
          throw new Error(`theme.fontFamilies.${id}.cssFaces[${index}].style is invalid`);
        }
        requireString(
          face.postScriptName,
          `theme.fontFamilies.${id}.cssFaces[${index}].postScriptName`,
        );
        requireStringArray(
          face.sources,
          `theme.fontFamilies.${id}.cssFaces[${index}].sources`,
        );
      }
    }
  }

  const roles = requireRecord(root.fontRoles, "theme.fontRoles");
  for (const [id, rawRole] of Object.entries(roles)) {
    const role = requireRecord(rawRole, `theme.fontRoles.${id}`);
    for (const slot of ["latin", "cjk"] as const) {
      const family = requireString(role[slot], `theme.fontRoles.${id}.${slot}`);
      if (!(family in families)) {
        throw new Error(`theme.fontRoles.${id}.${slot} references unknown family: ${family}`);
      }
    }
    if (!["serif", "sans-serif", "monospace"].includes(String(role.generic))) {
      throw new Error(`theme.fontRoles.${id}.generic is invalid`);
    }
  }

  const typography = requireRecord(root.typography, "theme.typography");
  const requiredStyles = [
    "title",
    "subtitle",
    "h1",
    "h2",
    "h3",
    "h4",
    "body",
    "list",
    "quote",
    "codeBlock",
    "caption",
  ] as const;

  const candidate = { ...root, fontRoles: roles } as unknown as Theme;
  for (const key of requiredStyles) {
    validateTextStyle(candidate, key, typography[key]);
  }

  const table = requireRecord(typography.table, "theme.typography.table");
  requireString(table.font, "theme.typography.table.font");
  requireNumber(table.sizePt, "theme.typography.table.sizePt");
  requireNumber(table.lineHeight, "theme.typography.table.lineHeight");
  requireNumber(table.spaceBeforePt, "theme.typography.table.spaceBeforePt", {
    allowZero: true,
  });
  requireNumber(table.spaceAfterPt, "theme.typography.table.spaceAfterPt", {
    allowZero: true,
  });
  requireNumber(table.headerWeight, "theme.typography.table.headerWeight");
  requireNumber(table.borderTopPt, "theme.typography.table.borderTopPt");
  requireNumber(table.borderHeaderPt, "theme.typography.table.borderHeaderPt");
  requireNumber(table.borderBottomPt, "theme.typography.table.borderBottomPt");
  requireNumber(table.cellPaddingPt, "theme.typography.table.cellPaddingPt");

  const docx = requireRecord(root.docx, "theme.docx");
  const language = requireRecord(docx.language, "theme.docx.language");
  requireString(language.latin, "theme.docx.language.latin");
  requireString(language.eastAsia, "theme.docx.language.eastAsia");
  requireRecord(docx.styleIds, "theme.docx.styleIds");
  requireRecord(docx.captionPlacement, "theme.docx.captionPlacement");
}

export async function loadTheme(path = THEME_PATH): Promise<Theme> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await Bun.file(path).text());
  } catch (error) {
    throw new Error(`Unable to read theme JSON at ${path}: ${String(error)}`);
  }
  validateTheme(parsed);
  return parsed;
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
