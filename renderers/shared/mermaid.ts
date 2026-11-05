import { mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { Resvg } from "@resvg/resvg-js";
import { render } from "pele";

import { fontStack, type Theme } from "./theme";
import {
  fitFigureSize,
  type FigureSizeRequest,
  type FittedFigureSize,
} from "./figure-size";

const PROJECT_ROOT = resolve(import.meta.dir, "../..");
const DEFAULT_CACHE_DIR = resolve(PROJECT_ROOT, "outputs/cache/mermaid");
const CACHE_VERSION = "pele-1.13.0/static-svg-v4";
const BASE_FONT_SIZE = 14;

type MermaidThemeStyle = {
  diagramFont: string;
  monoFont: string;
  defaultFont: string;
  variables: Record<string, string>;
};

const mermaidThemes = new WeakMap<Theme, MermaidThemeStyle>();

function mermaidTheme(theme: Theme): MermaidThemeStyle {
  let style = mermaidThemes.get(theme);
  if (style) {
    return style;
  }

  const diagramFont = fontStack(theme, "heading", "css").join(", ");
  const monoFont = fontStack(theme, "mono", "css").join(", ");
  style = {
    diagramFont,
    monoFont,
    defaultFont: fontStack(theme, "heading", "css")[0]!,
    variables: {
      "--pele-bg": "#ffffff",
      "--pele-fg": "#000000",
      "--pele-fg-on-light": "#000000",
      "--pele-fg-on-dark": "#ffffff",
      "--pele-muted": "#4d4d4d",
      "--pele-line": "#000000",
      "--pele-surface": "#ffffff",
      "--pele-surface-alt": "#f5f5f5",
      "--pele-border": "#000000",
      "--pele-accent": "#000000",
      "--pele-critical": "#000000",
      "--pele-error": "#000000",
      "--pele-font": diagramFont,
      "--pele-font-mono": monoFont,
      "--pele-title-weight": "700",
      "--pele-heading-weight": "700",
      "--pele-bold-weight": "700",
      "--pele-radius": "4",
      "--pele-series-1": "#000000",
      "--pele-series-2": "#4d4d4d",
      "--pele-series-3": "#666666",
      "--pele-series-4": "#7f7f7f",
      "--pele-series-5": "#999999",
      "--pele-series-6": "#b3b3b3",
      "--pele-series-7": "#cccccc",
      "--pele-series-8": "#e6e6e6",
      "--_bg": "#ffffff",
      "--_fg": "#000000",
      "--_m": "#4d4d4d",
      "--_l": "#000000",
      "--_s": "#ffffff",
      "--_a": "#f5f5f5",
      "--_b": "#000000",
      "--_c": "#000000",
      "--_r": "4",
      "--_fm": monoFont,
    },
  };
  mermaidThemes.set(theme, style);
  return style;
}

export interface MermaidAsset {
  hash: string;
  svgPath: string;
  pngPath: string;
  width: number;
  height: number;
  type: string;
}

export interface MermaidRenderOptions {
  cacheDir?: string;
  force?: boolean;
}

export type MermaidDisplaySize = FittedFigureSize;

function escapeAttribute(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function replaceCssVariables(
  value: string,
  variables: Record<string, string>,
): string {
  let current = value;
  for (let pass = 0; pass < 4; pass += 1) {
    const next = current.replace(
      /var\((--[A-Za-z0-9_-]+)(?:,\s*([^()]*))?\)/g,
      (match, name: string, fallback: string | undefined) =>
        variables[name] ?? fallback?.trim() ?? match,
    );
    if (next === current) {
      return current;
    }
    current = next;
  }
  return current;
}

function removeAttribute(attributes: string, name: string): string {
  return attributes.replace(
    new RegExp(`\\s${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}="[^"]*"`, "g"),
    "",
  );
}

function inlineStyleAttributes(svg: string): string {
  return svg.replace(
    /<([A-Za-z][A-Za-z0-9:_-]*)([^<>]*?)(\/?)>/g,
    (element, name: string, attributes: string, selfClosing: string) => {
      const style = attributes.match(/\sstyle="([^"]*)"/);
      if (!style) {
        return element;
      }

      let nextAttributes = attributes.replace(style[0], "");
      for (const declaration of (style[1] ?? "").split(";")) {
        const separator = declaration.indexOf(":");
        if (separator < 0) {
          continue;
        }
        const property = declaration.slice(0, separator).trim();
        const cssValue = declaration
          .slice(separator + 1)
          .replace(/\s*!important\s*$/, "")
          .trim();
        if (
          !cssValue ||
          ![
            "rx",
            "ry",
            "font-family",
            "font-size",
            "font-style",
            "font-weight",
            "fill",
            "stroke",
            "stroke-width",
            "opacity",
          ].includes(property)
        ) {
          continue;
        }
        nextAttributes = removeAttribute(nextAttributes, property);
        nextAttributes += ` ${property}="${escapeAttribute(cssValue)}"`;
      }
      return `<${name}${nextAttributes}${selfClosing}>`;
    },
  );
}

function setRootAttributes(
  svg: string,
  width: number,
  height: number,
  style: MermaidThemeStyle,
): string {
  return svg.replace(/^<svg\b([^>]*)>/, (_element, attributes: string) => {
    let next = removeAttribute(attributes, "style");
    for (const [name, value] of [
      ["width", String(width)],
      ["height", String(height)],
      ["font-family", style.diagramFont],
      ["font-size", String(BASE_FONT_SIZE)],
      ["fill", "#000000"],
      ["preserveAspectRatio", "xMidYMid meet"],
    ] as const) {
      next = removeAttribute(next, name);
      next += ` ${name}="${escapeAttribute(value)}"`;
    }
    return `<svg${next}>`;
  });
}

export function staticizeMermaidSvg(
  svg: string,
  width: number,
  height: number,
  theme: Theme,
): string {
  const style = mermaidTheme(theme);
  const flattened = inlineStyleAttributes(
    setRootAttributes(
      replaceCssVariables(svg, style.variables),
      width,
      height,
      style,
    ),
  );

  if (/<foreignObject\b/i.test(flattened)) {
    throw new Error("Mermaid SVG contains foreignObject and is not portable.");
  }
  if (/var\(--/i.test(flattened)) {
    throw new Error("Mermaid SVG still contains unresolved CSS variables.");
  }
  return flattened;
}

function hashSource(source: string, theme: Theme): string {
  const style = mermaidTheme(theme);
  const hasher = new Bun.CryptoHasher("sha256");
  hasher.update(CACHE_VERSION);
  hasher.update("\0");
  hasher.update(style.diagramFont);
  hasher.update("\0");
  hasher.update(style.monoFont);
  hasher.update("\0");
  hasher.update(source.replaceAll("\r\n", "\n").trim());
  return hasher.digest("hex").slice(0, 20);
}

function rasterWidth(width: number, height: number): number {
  const maxRasterHeight = 6000;
  const requestedScale = 2;
  const heightLimitedScale = Math.min(
    requestedScale,
    maxRasterHeight / Math.max(height, 1),
  );
  return Math.max(640, Math.round(width * heightLimitedScale));
}

async function readCachedAsset(
  hash: string,
  metaPath: string,
): Promise<MermaidAsset | undefined> {
  try {
    const asset = (await Bun.file(metaPath).json()) as MermaidAsset;
    if (
      asset.hash === hash &&
      (await Bun.file(asset.svgPath).exists()) &&
      (await Bun.file(asset.pngPath).exists())
    ) {
      return asset;
    }
  } catch {
    // Missing or stale cache entries are regenerated below.
  }
  return undefined;
}

export async function ensureMermaidAsset(
  source: string,
  theme: Theme,
  options: MermaidRenderOptions = {},
): Promise<MermaidAsset> {
  const normalized = source.replaceAll("\r\n", "\n").trim();
  if (!normalized) {
    throw new Error("Mermaid source is empty.");
  }

  const cacheDir = resolve(options.cacheDir ?? DEFAULT_CACHE_DIR);
  const hash = hashSource(normalized, theme);
  const svgPath = resolve(cacheDir, `${hash}.svg`);
  const pngPath = resolve(cacheDir, `${hash}.png`);
  const metaPath = resolve(cacheDir, `${hash}.json`);

  if (!options.force) {
    const cached = await readCachedAsset(hash, metaPath);
    if (cached) {
      return cached;
    }
  }

  const style = mermaidTheme(theme);
  const result = render(normalized, {
    fontFamily: style.diagramFont,
    fontFamilyMono: style.monoFont,
    fontSize: BASE_FONT_SIZE,
    idPrefix: `pilcrow-mermaid-${hash.slice(0, 8)}`,
    responsive: false,
    maxWidth: 900,
    autoDirection: false,
    padding: 8,
    config: {
      theme: "base",
      themeVariables: {
        background: "#ffffff",
        fontFamily: style.diagramFont,
        fontSize: `${BASE_FONT_SIZE}px`,
        primaryColor: "#ffffff",
        primaryTextColor: "#000000",
        primaryBorderColor: "#000000",
        secondaryColor: "#ffffff",
        tertiaryColor: "#ffffff",
        lineColor: "#000000",
        textColor: "#000000",
        mainBkg: "#ffffff",
        nodeBorder: "#000000",
        nodeTextColor: "#000000",
        clusterBkg: "#ffffff",
        clusterBorder: "#000000",
        edgeLabelBackground: "#ffffff",
      },
      flowchart: {
        htmlLabels: false,
        curve: "linear",
      },
    },
  });

  const svg = staticizeMermaidSvg(result.svg, result.width, result.height, theme);
  const raster = new Resvg(svg, {
    fitTo: {
      mode: "width",
      value: rasterWidth(result.width, result.height),
    },
    background: "#ffffff",
    font: {
      loadSystemFonts: true,
      defaultFontFamily: style.defaultFont,
    },
  }).render().asPng();

  const asset: MermaidAsset = {
    hash,
    svgPath,
    pngPath,
    width: result.width,
    height: result.height,
    type: result.type,
  };
  await mkdir(cacheDir, { recursive: true });
  await Promise.all([
    Bun.write(svgPath, svg),
    Bun.write(pngPath, raster),
    Bun.write(metaPath, `${JSON.stringify(asset, null, 2)}\n`),
  ]);
  return asset;
}

export async function readMermaidAsset(
  asset: MermaidAsset,
): Promise<{ svg: Uint8Array; png: Uint8Array }> {
  const [svg, png] = await Promise.all([
    readFile(asset.svgPath),
    readFile(asset.pngPath),
  ]);
  return { svg, png };
}

export function fitMermaidSize(
  asset: Pick<MermaidAsset, "width" | "height">,
  request: FigureSizeRequest = {},
): MermaidDisplaySize {
  if (asset.width <= 0 || asset.height <= 0) {
    throw new Error("Mermaid asset has invalid dimensions.");
  }
  return fitFigureSize(
    asset.width * (25.4 / 96),
    asset.height * (25.4 / 96),
    request,
  );
}

export function mermaidSizeWarnings(
  size: MermaidDisplaySize,
  label = "Mermaid",
): string[] {
  const warnings: string[] = [];
  if (size.heightMm >= 190) {
    warnings.push(
      `${label}: figure is ${size.heightMm.toFixed(1)}mm high and may leave a large gap before it.`,
    );
  }
  const effectiveFontPt = 10.5 * size.scale;
  if (effectiveFontPt < 7) {
    warnings.push(
      `${label}: diagram text is about ${effectiveFontPt.toFixed(1)}pt after scaling and may be hard to read.`,
    );
  }
  return warnings;
}

export function mermaidAssetUrl(asset: MermaidAsset): string {
  return pathToFileURL(asset.svgPath).href;
}
