import type { Theme } from "./theme";

export interface FigureSizeRequest {
  widthMm?: number;
  heightMm?: number;
}

export interface FigureBounds {
  maxWidthMm: number;
  maxHeightMm: number;
}

export interface FittedFigureSize {
  widthMm: number;
  heightMm: number;
  scale: number;
  capped: boolean;
}

function positive(value: number, label: string): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} must be a positive finite number.`);
  }
  return value;
}

export function fitFigureSize(
  naturalWidthMm: number,
  naturalHeightMm: number,
  request: FigureSizeRequest = {},
  maxWidthMm: number,
  maxHeightMm: number,
): FittedFigureSize {
  const naturalWidth = positive(naturalWidthMm, "Natural width");
  const naturalHeight = positive(naturalHeightMm, "Natural height");
  const width = request.widthMm === undefined
    ? undefined
    : positive(request.widthMm, "Requested width");
  const height = request.heightMm === undefined
    ? undefined
    : positive(request.heightMm, "Requested height");

  let scale = 1;
  if (width !== undefined && height !== undefined) {
    scale = Math.min(width / naturalWidth, height / naturalHeight);
  } else if (width !== undefined) {
    scale = width / naturalWidth;
  } else if (height !== undefined) {
    scale = height / naturalHeight;
  }

  let fittedWidth = naturalWidth * scale;
  let fittedHeight = naturalHeight * scale;
  const capScale = Math.min(
    1,
    maxWidthMm / fittedWidth,
    maxHeightMm / fittedHeight,
  );
  const capped = capScale < 1;
  fittedWidth *= capScale;
  fittedHeight *= capScale;

  return {
    widthMm: fittedWidth,
    heightMm: fittedHeight,
    scale: scale * capScale,
    capped,
  };
}

export function figureBounds(theme: Theme): FigureBounds {
  const contentWidthMm =
    theme.page.widthMm -
    theme.page.marginsMm.left -
    theme.page.marginsMm.right;
  return {
    maxWidthMm:
      contentWidthMm * theme.typography.image.maxWidthPercent / 100,
    maxHeightMm: theme.typography.image.maxHeightMm,
  };
}

export function parseFigureSizeAttributes(value: string): FigureSizeRequest {
  const block = value.trim().match(/^\{([\s\S]*)\}$/);
  if (!block) {
    throw new Error(
      'Figure size attributes must use the form {width=90mm height=160mm}.',
    );
  }

  const result: FigureSizeRequest = {};
  const source = block[1]!.trim();
  if (!source) {
    return result;
  }
  for (const item of source.split(/[\s,]+/)) {
    if (!item) {
      continue;
    }
    const match = item.match(/^(width|height)=(\d+(?:\.\d+)?)mm$/);
    if (!match) {
      throw new Error(
        `Unsupported figure size attribute "${item}". Use width/height with mm.`,
      );
    }
    const key = match[1] as "width" | "height";
    if (result[`${key}Mm`] !== undefined) {
      throw new Error(`Duplicate figure size attribute: ${key}`);
    }
    result[`${key}Mm`] = Number(match[2]);
  }
  return result;
}

export function splitLeadingFigureSizeAttributes(value: string): {
  size: FigureSizeRequest;
  rest: string;
} {
  const trimmed = value.trim();
  if (!trimmed.startsWith("{")) {
    return { size: {}, rest: trimmed };
  }
  const end = trimmed.indexOf("}");
  if (end < 0) {
    throw new Error("Unclosed figure size attribute block.");
  }
  return {
    size: parseFigureSizeAttributes(trimmed.slice(0, end + 1)),
    rest: trimmed.slice(end + 1).trim(),
  };
}

export function formatMillimeters(value: number): string {
  return `${Number(value.toFixed(3))}mm`;
}
