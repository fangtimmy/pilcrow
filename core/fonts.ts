import type { Theme } from "./theme";

export type FontTarget = "css" | "typst";

export interface FontFamilyConfig {
  label: string;
  fontconfigNames: string[];
  typstNames: string[];
  cssAlias?: string;
  cssFaces?: Array<{
    weight: number;
    style: "normal" | "italic";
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

export const FONT_FAMILIES: Record<string, FontFamilyConfig> = {
  liberationSerif: {
    label: "Liberation Serif",
    fontconfigNames: ["Liberation Serif"],
    typstNames: ["Liberation Serif"],
    cssStack: ["Liberation Serif"],
    typstStack: ["Liberation Serif"],
    docxName: "Liberation Serif",
  },
  liberationSans: {
    label: "Liberation Sans",
    fontconfigNames: ["Liberation Sans"],
    typstNames: ["Liberation Sans"],
    cssStack: ["Liberation Sans"],
    typstStack: ["Liberation Sans"],
    docxName: "Liberation Sans",
  },
  dreamHanSerif: {
    label: "梦源宋体 CN",
    fontconfigNames: ["梦源宋体 CN", "Dream Han Serif CN"],
    typstNames: ["Dream Han Serif"],
    cssAlias: "Pilcrow Body CJK",
    cssFaces: [
      {
        weight: 400,
        style: "normal",
        sources: ["Dream Han Serif CN W7", "梦源宋体 CN W7"],
      },
      {
        weight: 700,
        style: "normal",
        sources: ["Dream Han Serif CN W19", "梦源宋体 CN W19"],
      },
    ],
    cssStack: [
      "Pilcrow Body CJK",
      "Source Han Serif SC",
      "Noto Serif CJK SC",
      "Songti SC",
    ],
    typstStack: ["Dream Han Serif", "Songti SC"],
    docxName: "梦源宋体 CN",
  },
  dreamHanSans: {
    label: "梦源黑体 CN",
    fontconfigNames: ["梦源黑体 CN", "Dream Han Sans CN"],
    typstNames: ["Dream Han Sans"],
    cssAlias: "Pilcrow Heading CJK",
    cssFaces: [
      {
        weight: 400,
        style: "normal",
        sources: ["Dream Han Sans CN W8", "梦源黑体 CN W8"],
      },
      {
        weight: 700,
        style: "normal",
        sources: ["Dream Han Sans CN W21", "梦源黑体 CN W21"],
      },
    ],
    cssStack: [
      "Pilcrow Heading CJK",
      "Source Han Sans SC",
      "Noto Sans CJK SC",
      "Heiti SC",
    ],
    typstStack: ["Dream Han Sans", "Heiti SC"],
    docxName: "梦源黑体 CN",
  },
  mapleMono: {
    label: "Maple Mono NF CN",
    fontconfigNames: ["Maple Mono NF CN", "Maple Mono NF"],
    typstNames: ["Maple Mono NF"],
    cssStack: ["Maple Mono NF CN"],
    typstStack: ["Maple Mono NF"],
    docxName: "Maple Mono NF CN",
  },
};

export function fontStack(
  theme: Theme,
  roleId: string,
  target: FontTarget,
): string[] {
  const role = theme.fontRoles[roleId];
  if (!role) {
    throw new Error(`Unknown font role: ${roleId}`);
  }

  const latin = FONT_FAMILIES[role.latin];
  const cjk = FONT_FAMILIES[role.cjk];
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
    latin: FONT_FAMILIES[role.latin]!.docxName,
    eastAsia: FONT_FAMILIES[role.cjk]!.docxName,
  };
}
