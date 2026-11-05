import { cp, copyFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { basename, dirname, extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { htmlInline } from "@lumis-sh/lumis/formatters";
import { fromHighlighter } from "@lumis-sh/markdown-it-lumis";
import { chromium } from "playwright-core";
import katex from "katex";
import MarkdownIt, { type MarkdownIt as MarkdownItInstance } from "markdown-it";
import texmath from "markdown-it-texmath";
import { parse as parseYaml } from "yaml";

import {
  getLumisHighlighter,
  lumisTheme,
} from "../../core/lumis";
import {
  figureBounds,
  formatMillimeters,
  parseFigureSizeAttributes,
  splitLeadingFigureSizeAttributes,
  type FigureSizeRequest,
} from "../../core/figure-size";
import {
  ensureMermaidAsset,
  fitMermaidSize,
  mermaidSizeWarnings,
} from "../../core/mermaid";
import { resolveExecutable } from "../../core/executable";
import {
  DEFAULT_THEME_ID,
  generatedThemeCssPath,
  loadTheme,
  type Theme,
} from "../../core/theme";

const PROJECT_ROOT = resolve(import.meta.dir, "../..");
const require = createRequire(import.meta.url);
const KATEX_CSS_PATH = require.resolve("katex/dist/katex.min.css");
const KATEX_DIST_DIR = dirname(KATEX_CSS_PATH);
const MERMAID_FENCE_PATTERN =
  /(^```mermaid(?:[ \t]+([^\r\n]*))?[ \t]*\r?\n)([\s\S]*?)(^```[ \t]*$)/gm;

interface Frontmatter {
  title?: string;
  subtitle?: string;
  author?: string;
  date?: string;
  lang?: string;
}

export interface MarkdownBuildOptions {
  themeId?: string;
  htmlOnly?: boolean;
  chromePath?: string;
}

export interface MarkdownBuildResult {
  htmlPath: string;
  pdfPath?: string;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function metadataString(value: unknown): string | undefined {
  if (typeof value === "string") {
    return value;
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (Array.isArray(value)) {
    const items = value.map(metadataString).filter((item): item is string => Boolean(item));
    return items.length > 0 ? items.join("、") : undefined;
  }
  return undefined;
}

function splitFrontmatter(source: string): {
  frontmatter: Frontmatter;
  markdown: string;
} {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) {
    return { frontmatter: {}, markdown: source };
  }

  const parsed = parseYaml(match[1] ?? "");
  if (parsed !== null && (typeof parsed !== "object" || Array.isArray(parsed))) {
    throw new Error("Markdown frontmatter must be a YAML mapping");
  }

  const data = (parsed ?? {}) as Record<string, unknown>;
  return {
    frontmatter: {
      title: metadataString(data.title),
      subtitle: metadataString(data.subtitle),
      author: metadataString(data.author),
      date: metadataString(data.date),
      lang: metadataString(data.lang),
    },
    markdown: source.slice(match[0].length),
  };
}

function isExternalUrl(value: string): boolean {
  return (
    value.startsWith("#") ||
    value.startsWith("//") ||
    /^[A-Za-z][A-Za-z0-9+.-]*:/.test(value)
  );
}

function rewriteRelativeUrls(html: string, sourceDir: string): string {
  return html.replace(
    /\b(src|href)=(["'])(.*?)\2/gi,
    (match, attribute: string, quote: string, value: string) => {
      if (!value || isExternalUrl(value)) {
        return match;
      }
      const fileUrl = pathToFileURL(resolve(sourceDir, value)).href;
      return `${attribute}=${quote}${fileUrl}${quote}`;
    },
  );
}

async function createMarkdownRenderer(theme: Theme): Promise<MarkdownItInstance> {
  const highlighter = await getLumisHighlighter();
  const markdown = new MarkdownIt({
    html: true,
    linkify: true,
    typographer: false,
    breaks: false,
  });
  markdown.use(fromHighlighter(highlighter, {
    formatter: (language) => htmlInline({
      language,
      theme: lumisTheme(theme),
      preClass: "code-block",
      includeHighlights: true,
    }),
  }));

  markdown.use(texmath, {
    engine: katex,
    delimiters: "dollars",
    katexOptions: {
      throwOnError: true,
      strict: "warn",
    },
  });

  markdown.core.ruler.after("inline", "pilcrow-image-size", (state) => {
    for (const [tokenIndex, token] of state.tokens.entries()) {
      if (token.type !== "inline" || !token.children) {
        continue;
      }
      for (let index = 0; index < token.children.length; index += 1) {
        const image = token.children[index]!;
        const suffix = token.children[index + 1];
        if (
          image.type !== "image" ||
          suffix?.type !== "text" ||
          !suffix.content.startsWith("{")
        ) {
          continue;
        }
        const match = suffix.content.match(/^\{[^{}]*\}/);
        if (!match) {
          if (/^\{\s*(?:width|height)\s*=/.test(suffix.content)) {
            throw new Error("Unclosed image size attributes.");
          }
          continue;
        }
        const body = match[0].slice(1, -1);
        if (!/(?:^|[\s,])(?:width|height)\s*=/.test(body)) {
          continue;
        }
        image.meta = {
          ...(image.meta ?? {}),
          pilcrowFigureSize: parseFigureSizeAttributes(match[0]),
        };
        suffix.content = suffix.content.slice(match[0].length).trimStart();
        if (!suffix.content) {
          token.children.splice(index + 1, 1);
        }
      }
      const onlyChild = token.children[0];
      if (
        token.children.length === 1 &&
        onlyChild?.type === "image" &&
        state.tokens[tokenIndex - 1]?.type === "paragraph_open" &&
        state.tokens[tokenIndex + 1]?.type === "paragraph_close"
      ) {
        onlyChild.meta = {
          ...(onlyChild.meta ?? {}),
          pilcrowImageFigure: true,
        };
      }
    }
  });

  const defaultImageRenderer = markdown.renderer.rules.image;
  const defaultParagraphOpen = markdown.renderer.rules.paragraph_open;
  const defaultParagraphClose = markdown.renderer.rules.paragraph_close;
  markdown.renderer.rules.image = (tokens, index, options, env, self) => {
    const token = tokens[index]!;
    const size = (token.meta as { pilcrowFigureSize?: FigureSizeRequest } | null)
      ?.pilcrowFigureSize;
    if (size) {
      const styles: string[] = [];
      if (size.widthMm !== undefined && size.heightMm !== undefined) {
        styles.push(
          `max-width:${formatMillimeters(size.widthMm)}`,
          `max-height:${formatMillimeters(size.heightMm)}`,
          "width:auto",
          "height:auto",
        );
      } else if (size.widthMm !== undefined) {
        styles.push(
          `width:${formatMillimeters(size.widthMm)}`,
          "height:auto",
          "max-width:100%",
        );
      } else if (size.heightMm !== undefined) {
        styles.push(
          `height:${formatMillimeters(size.heightMm)}`,
          "width:auto",
          "max-width:100%",
        );
      }
      if (styles.length > 0) {
        token.attrSet("style", styles.join(";"));
      }
    }
    const rendered = defaultImageRenderer
      ? defaultImageRenderer(tokens, index, options, env, self)
      : self.renderToken(tokens, index, options);
    const isFigure = (
      token.meta as { pilcrowImageFigure?: boolean } | null
    )?.pilcrowImageFigure;
    if (isFigure && token.content.trim()) {
      return `${rendered}\n<figcaption>${escapeHtml(token.content)}</figcaption>`;
    }
    return rendered;
  };
  markdown.renderer.rules.paragraph_open = (tokens, index, options, env, self) => {
    const inline = tokens[index + 1];
    const image = inline?.children?.[0];
    if (
      inline?.type === "inline" &&
      inline.children?.length === 1 &&
      image?.type === "image" &&
      (image.meta as { pilcrowImageFigure?: boolean } | null)?.pilcrowImageFigure
    ) {
      return '<figure class="image-figure">\n';
    }
    return defaultParagraphOpen
      ? defaultParagraphOpen(tokens, index, options, env, self)
      : self.renderToken(tokens, index, options);
  };
  markdown.renderer.rules.paragraph_close = (
    tokens,
    index,
    options,
    env,
    self,
  ) => {
    const inline = tokens[index - 1];
    const image = inline?.children?.[0];
    if (
      inline?.type === "inline" &&
      inline.children?.length === 1 &&
      image?.type === "image" &&
      (image.meta as { pilcrowImageFigure?: boolean } | null)?.pilcrowImageFigure
    ) {
      return "</figure>\n";
    }
    return defaultParagraphClose
      ? defaultParagraphClose(tokens, index, options, env, self)
      : self.renderToken(tokens, index, options);
  };

  return markdown;
}

async function readStyles(themeId: string): Promise<string> {
  const paths = [
    generatedThemeCssPath(themeId),
    join(import.meta.dir, "styles", "base.css"),
    join(import.meta.dir, "styles", "screen.css"),
    join(import.meta.dir, "styles", "print.css"),
  ];
  const parts = await Promise.all(paths.map((path) => Bun.file(path).text()));
  return parts.join("\n");
}

function renderDocumentHtml(options: {
  bodyHtml: string;
  frontmatter: Frontmatter;
  fallbackTitle: string;
  styles: string;
}): string {
  const lang = options.frontmatter.lang ?? "zh-CN";
  const title = options.frontmatter.title ?? options.fallbackTitle;
  const meta = [options.frontmatter.author, options.frontmatter.date]
    .filter((value): value is string => Boolean(value))
    .join(" · ");

  return `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="generator" content="pilcrow">
  <title>${escapeHtml(title)}</title>
  <link rel="stylesheet" href="assets/katex/katex.min.css">
  <style>
${options.styles}
  </style>
</head>
<body>
  <main class="document">
    <header class="doc-header">
      <h1 class="doc-title">${escapeHtml(title)}</h1>
      ${options.frontmatter.subtitle ? `<p class="doc-subtitle">${escapeHtml(options.frontmatter.subtitle)}</p>` : ""}
      ${meta ? `<p class="doc-meta">${escapeHtml(meta)}</p>` : ""}
    </header>
    <article class="content">
${options.bodyHtml}
    </article>
  </main>
</body>
</html>
`;
}

async function copyKatexAssets(outputDir: string): Promise<void> {
  const targetDir = join(outputDir, "assets", "katex");
  await mkdir(targetDir, { recursive: true });
  await copyFile(KATEX_CSS_PATH, join(targetDir, "katex.min.css"));
  await cp(join(KATEX_DIST_DIR, "fonts"), join(targetDir, "fonts"), {
    recursive: true,
    force: true,
  });
}

async function renderMermaidFences(
  markdown: string,
  outputDir: string,
  theme: Theme,
): Promise<{
  markdown: string;
  replacements: Array<{ token: string; html: string }>;
}> {
  const replacements: Array<{ token: string; html: string }> = [];
  const assetsDir = join(outputDir, "assets", "mermaid");
  await mkdir(assetsDir, { recursive: true });

  let index = 0;
  let output = "";
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = MERMAID_FENCE_PATTERN.exec(markdown)) !== null) {
    output += markdown.slice(cursor, match.index);
    const info = splitLeadingFigureSizeAttributes(match[2] ?? "");
    const caption = info.rest || undefined;
    const source = (match[3] ?? "")
      .replaceAll("\r\n", "\n")
      .replace(/\n$/, "");
    const asset = await ensureMermaidAsset(source, theme);
    const bounds = figureBounds(theme);
    const size = fitMermaidSize(
      asset,
      info.size,
      bounds.maxWidthMm,
      bounds.maxHeightMm,
    );
    for (const warning of mermaidSizeWarnings(
      size,
      caption ?? `Mermaid ${asset.hash}`,
    )) {
      console.warn(warning);
    }
    const outputSvg = join(assetsDir, `${asset.hash}.svg`);
    await copyFile(asset.svgPath, outputSvg);

    const token = `<!--PILCROW_MERMAID_${index}_${asset.hash}-->`;
    const alt = caption || "Mermaid 图表";
    const captionHtml = caption
      ? `\n  <figcaption>${escapeHtml(caption)}</figcaption>`
      : "";
    replacements.push({
      token,
      html: `<figure class="mermaid-diagram">
  <img src="assets/mermaid/${asset.hash}.svg" width="${asset.width}" height="${asset.height}" style="width:${formatMillimeters(size.widthMm)};height:${formatMillimeters(size.heightMm)}" alt="${escapeHtml(alt)}">${captionHtml}
</figure>`,
    });
    output += `\n\n${token}\n\n`;
    cursor = match.index + match[0].length;
    index += 1;
  }

  output += markdown.slice(cursor);
  return { markdown: output, replacements };
}

function findChrome(chromePath?: string): string {
  return resolveExecutable(
    {
      label: "Chrome",
      env: "CHROME_PATH",
      commands: ["google-chrome", "chromium", "chrome"],
    },
    chromePath,
  );
}

async function renderPdf(htmlPath: string, pdfPath: string, chromePath?: string): Promise<void> {
  const executablePath = findChrome(chromePath);
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ["--allow-file-access-from-files"],
  });

  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(htmlPath).href, { waitUntil: "networkidle" });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        [...document.images].map((image) => {
          if (image.complete) {
            return Promise.resolve();
          }
          return new Promise<void>((resolveImage, rejectImage) => {
            image.addEventListener("load", () => resolveImage(), { once: true });
            image.addEventListener(
              "error",
              () => rejectImage(new Error(`Failed to load image: ${image.src}`)),
              { once: true },
            );
          });
        }),
      );
    });

    await page.pdf({
      path: pdfPath,
      format: "A4",
      printBackground: true,
      preferCSSPageSize: true,
      margin: {
        top: "0",
        right: "0",
        bottom: "0",
        left: "0",
      },
    });
  } finally {
    await browser.close();
  }
}

export async function buildMarkdownDocument(
  inputPath: string,
  outputBase: string,
  options: MarkdownBuildOptions = {},
): Promise<MarkdownBuildResult> {
  const absoluteInput = resolve(inputPath);
  const absoluteOutputBase = resolve(outputBase);
  const source = await Bun.file(absoluteInput).text();
  const themeId = options.themeId ?? DEFAULT_THEME_ID;
  const theme = await loadTheme(themeId);
  const { frontmatter, markdown } = splitFrontmatter(source);
  const htmlPath = `${absoluteOutputBase}.html`;
  const pdfPath = `${absoluteOutputBase}.pdf`;
  await mkdir(dirname(htmlPath), { recursive: true });
  const mermaid = await renderMermaidFences(markdown, dirname(htmlPath), theme);
  const markdownRenderer = await createMarkdownRenderer(theme);
  let bodyHtml = rewriteRelativeUrls(
    markdownRenderer.render(mermaid.markdown),
    dirname(absoluteInput),
  );
  for (const replacement of mermaid.replacements) {
    bodyHtml = bodyHtml.replace(replacement.token, replacement.html);
  }
  const styles = await readStyles(themeId);
  const fallbackTitle = basename(absoluteInput, extname(absoluteInput));
  const html = renderDocumentHtml({
    bodyHtml,
    frontmatter,
    fallbackTitle,
    styles,
  });

  await copyKatexAssets(dirname(htmlPath));
  await Bun.write(htmlPath, html);

  if (options.htmlOnly) {
    return { htmlPath };
  }

  await renderPdf(htmlPath, pdfPath, options.chromePath);
  return { htmlPath, pdfPath };
}
