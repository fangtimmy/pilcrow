import { readFile } from "node:fs/promises";
import { basename, extname, resolve } from "node:path";
import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  ImageRun,
  LevelFormat,
  LevelSuffix,
  LineRuleType,
  Math,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  UnderlineType,
  WidthType,
  type IBorderOptions,
  type IBordersOptions,
  type ICharacterStyleOptions,
  type ILevelsOptions,
  type INumberingOptions,
  type IParagraphStyleOptions,
  type IRunStylePropertiesOptions,
  type IStylesOptions,
} from "docx";
import { latexToMath } from "docx/math";
import { imageSize } from "image-size";

import {
  figureBounds,
  fitFigureSize,
  type FigureSizeRequest,
} from "../../core/figure-size";
import {
  ensureMermaidAsset,
  fitMermaidSize,
  mermaidSizeWarnings,
} from "../../core/mermaid";
import { highlightCode } from "./highlight";
import {
  type DocxStyleSpec,
  type DocxTheme,
  buildDocxTheme,
  twipsToPt,
} from "./theme";
import {
  loadTheme,
  type Alignment,
  type Theme as PilcrowTheme,
} from "../../core/theme";

const THEME_SCRIPT_CODES = [
  "Jpan",
  "Hang",
  "Hans",
  "Hant",
  "Arab",
  "Hebr",
  "Thai",
  "Ethi",
  "Beng",
  "Gujr",
  "Khmr",
  "Knda",
  "Guru",
  "Cans",
  "Cher",
  "Yiii",
  "Tibt",
  "Thaa",
  "Deva",
  "Telu",
  "Taml",
  "Syrc",
  "Orya",
  "Mlym",
  "Laoo",
  "Sinh",
  "Mong",
  "Viet",
  "Uigh",
  "Geor",
  "Armn",
  "Bugi",
  "Bopo",
  "Java",
  "Lisu",
  "Mymr",
  "Nkoo",
  "Olck",
  "Osma",
  "Phag",
  "Syrn",
  "Syrj",
  "Syre",
  "Sora",
  "Tale",
  "Talu",
  "Tfng",
] as const;
const EAST_ASIAN_SCRIPTS = new Set(["Jpan", "Hang", "Hans", "Hant", "Bopo"]);

export class Text {
  constructor(
    public readonly value: string,
    public readonly bold = false,
    public readonly italic = false,
  ) {}
}

export class InlineCode {
  constructor(public readonly value: string) {}
}

export class Link {
  constructor(
    public readonly value: string,
    public readonly url: string,
  ) {}
}

export class InlineMath {
  constructor(public readonly latex: string) {}
}

export type InlinePart = Text | InlineCode | Link | InlineMath;
export type InlineContent = string | readonly InlinePart[];
export type FigureSizeOptions = FigureSizeRequest;
type Block = Paragraph | Table;

type RunOverrides = {
  bold?: boolean;
};

const ALIGNMENTS = {
  left: AlignmentType.LEFT,
  center: AlignmentType.CENTER,
  both: AlignmentType.BOTH,
} as const;

function paragraphAlignment(
  alignment: Alignment,
): (typeof ALIGNMENTS)[keyof typeof ALIGNMENTS] {
  return ALIGNMENTS[alignment === "justify" ? "both" : alignment];
}

function hexColor(value: string): string {
  return value.replace(/^#/, "").toUpperCase();
}

function fontAttributes(fonts: DocxTheme["documentDefaults"]["fonts"]) {
  return {
    ascii: fonts.latin,
    hAnsi: fonts.latin,
    eastAsia: fonts.eastAsia,
    cs: fonts.latin,
  };
}

function themeFontOptions(fonts: DocxTheme["documentDefaults"]["fonts"]) {
  return {
    ...fonts,
    complexScript: fonts.latin,
    scripts: Object.fromEntries(
      THEME_SCRIPT_CODES.map((script) => [
        script,
        EAST_ASIAN_SCRIPTS.has(script) ? fonts.eastAsia : fonts.latin,
      ]),
    ),
  };
}

function documentTheme(theme: DocxTheme) {
  const headings =
    theme.styles.title?.fonts ??
    theme.styles.h1?.fonts ??
    theme.documentDefaults.fonts;
  return {
    name: "Pilcrow",
    fonts: {
      headings: themeFontOptions(headings),
      body: themeFontOptions(theme.documentDefaults.fonts),
    },
  };
}

function border(
  value: { sizeEighthsPt: number; color: string },
  space = 0,
): IBorderOptions {
  return {
    style: BorderStyle.SINGLE,
    size: value.sizeEighthsPt,
    color: hexColor(value.color),
    space,
  };
}

function runProperties(
  theme: DocxTheme,
  spec: DocxStyleSpec,
): IRunStylePropertiesOptions {
  return {
    font: fontAttributes(spec.fonts ?? theme.documentDefaults.fonts),
    bold: spec.bold ?? false,
    boldComplexScript: spec.bold ?? false,
    italics: false,
    color: hexColor(spec.color ?? theme.documentDefaults.color),
    ...(spec.background
      ? { shading: { fill: hexColor(spec.background) } }
      : {}),
    language: {
      value: theme.documentDefaults.language.latin,
      eastAsia: theme.documentDefaults.language.eastAsia,
    },
    ...(spec.sizeHalfPoints !== undefined ? { size: spec.sizeHalfPoints } : {}),
    ...(spec.underline
      ? {
          underline: {
            type: UnderlineType.SINGLE,
            color: hexColor(theme.documentDefaults.color),
          },
        }
      : {}),
  };
}

function paragraphProperties(
  theme: DocxTheme,
  spec: DocxStyleSpec,
  outlineLevel?: number,
): IParagraphStyleOptions["paragraph"] {
  const indent = {
    firstLine: spec.firstLineIndentTwips ?? 0,
    ...(spec.leftIndentTwips !== undefined
      ? { left: spec.leftIndentTwips }
      : {}),
    ...(spec.rightIndentTwips !== undefined
      ? { right: spec.rightIndentTwips }
      : {}),
  };
  const borders: IBordersOptions | undefined = spec.border
    ? (() => {
        const result: Record<string, IBorderOptions> = {};
        const space = globalThis.Math.round(
          twipsToPt(spec.paddingLeftTwips ?? theme.table.cellPaddingTwips),
        );
        const sides =
          spec.border.side === "all"
            ? (["top", "bottom", "left", "right"] as const)
            : ([spec.border.side] as const);
        for (const side of sides) {
          result[side] = border(spec.border, space);
        }
        return result;
      })()
    : undefined;

  return {
    alignment: ALIGNMENTS[spec.alignment ?? "left"],
    spacing: {
      before: spec.spaceBeforeTwips ?? 0,
      after: spec.spaceAfterTwips ?? 0,
      line: spec.lineSpacing?.exactTwips ?? 240,
      lineRule: LineRuleType.EXACT,
    },
    indent,
    keepNext: spec.keepNext ?? false,
    ...(outlineLevel !== undefined ? { outlineLevel } : {}),
    ...(borders ? { border: borders } : {}),
  };
}

function createStyles(theme: DocxTheme): IStylesOptions {
  const paragraphStyles: IParagraphStyleOptions[] = [];
  const characterStyles: ICharacterStyleOptions[] = [];
  const outlineLevels: Record<string, number> = {
    h1: 0,
    h2: 1,
    h3: 2,
    h4: 3,
  };
  const headingIds = new Set(
    Object.keys(outlineLevels)
      .map((key) => theme.styles[key]?.styleId)
      .filter((id): id is string => id !== undefined),
  );

  for (const spec of Object.values(theme.styles)) {
    if (spec.type === "character") {
      characterStyles.push({
        id: spec.styleId,
        name: spec.name,
        run: runProperties(theme, spec),
      });
      continue;
    }

    const outlineKey = Object.entries(theme.styles).find(
      ([, candidate]) => candidate.styleId === spec.styleId,
    )?.[0];
    paragraphStyles.push({
      id: spec.styleId,
      name: spec.name,
      basedOn: spec.styleId === "Normal" ? undefined : "Normal",
      next: headingIds.has(spec.styleId) || spec.styleId === "Title" ? "Normal" : undefined,
      quickFormat: true,
      paragraph: paragraphProperties(
        theme,
        spec,
        outlineKey ? outlineLevels[outlineKey] : undefined,
      ),
      run: runProperties(theme, spec),
    });
  }

  return {
    default: {
      document: {
        run: {
          font: fontAttributes(theme.documentDefaults.fonts),
          size: theme.documentDefaults.sizeHalfPoints,
          color: hexColor(theme.documentDefaults.color),
          language: {
            value: theme.documentDefaults.language.latin,
            eastAsia: theme.documentDefaults.language.eastAsia,
          },
        },
      },
    },
    paragraphStyles,
    characterStyles,
  };
}

function createNumbering(theme: DocxTheme): INumberingOptions {
  const list = theme.styles.list!;
  const levels = (kind: "bullet" | "ordered"): ILevelsOptions[] =>
    Array.from({ length: 9 }, (_, level) => ({
      level,
      format:
        kind === "bullet" ? LevelFormat.BULLET : LevelFormat.DECIMAL,
      text:
        kind === "bullet"
          ? "•"
          : `${Array.from({ length: level + 1 }, (_, index) => `%${index + 1}`).join(".")}.`,
      alignment: AlignmentType.START,
      suffix: LevelSuffix.TAB,
      style: {
        run: runProperties(theme, list),
        paragraph: {
          indent: {
            left: 420 * (level + 1),
            hanging: 240,
          },
        },
      },
    }));

  return {
    config: [
      { reference: "pilcrow-bullet", levels: levels("bullet") },
      { reference: "pilcrow-ordered", levels: levels("ordered") },
    ],
  };
}

export class DocumentBuilder {
  readonly theme: DocxTheme;
  private readonly sourceTheme: PilcrowTheme;
  private readonly children: Block[] = [];
  private listSequence = 0;
  private documentTitle = "";
  private documentAuthor = "";

  private constructor(theme: DocxTheme, sourceTheme: PilcrowTheme) {
    this.theme = theme;
    this.sourceTheme = sourceTheme;
  }

  static async create(themeId?: string): Promise<DocumentBuilder> {
    const sourceTheme = await loadTheme(themeId);
    return new DocumentBuilder(buildDocxTheme(sourceTheme), sourceTheme);
  }

  private styleId(name: string): string {
    const id = this.theme.styleIds[name];
    if (!id) {
      throw new Error(`Missing DOCX style ID: ${name}`);
    }
    return id;
  }

  private inlineChildren(
    content: InlineContent,
    overrides: RunOverrides = {},
  ): (TextRun | ExternalHyperlink | Math)[] {
    const parts = typeof content === "string" ? [new Text(content)] : content;
    return parts.map((part) => {
      if (part instanceof Text) {
        return new TextRun({
          text: part.value,
          ...(overrides.bold || part.bold ? { bold: true } : {}),
          ...(part.italic ? { italics: true } : {}),
        });
      }
      if (part instanceof InlineCode) {
        return new TextRun({
          text: part.value,
          style: this.styleId("inlineCode"),
          ...(overrides.bold ? { bold: true } : {}),
        });
      }
      if (part instanceof Link) {
        return new ExternalHyperlink({
          link: part.url,
          children: [
            new TextRun({
              text: part.value,
              style: this.styleId("link"),
              ...(overrides.bold ? { bold: true } : {}),
            }),
          ],
        });
      }
      if (part instanceof InlineMath) {
        return new Math({ children: latexToMath(part.latex) });
      }
      throw new TypeError(`Unsupported inline part: ${String(part)}`);
    });
  }

  private pushParagraph(
    styleId: string,
    content?: InlineContent,
    options: {
      alignment?: (typeof AlignmentType)[keyof typeof AlignmentType];
      spacing?: {
        before?: number;
        after?: number;
        line?: number;
        lineRule?: (typeof LineRuleType)[keyof typeof LineRuleType];
      };
      keepNext?: boolean;
      includeIfEmpty?: boolean;
      overrides?: RunOverrides;
    } = {},
  ): Paragraph {
    const paragraph = new Paragraph({
      style: styleId,
      alignment: options.alignment,
      spacing: options.spacing,
      keepNext: options.keepNext,
      includeIfEmpty: options.includeIfEmpty,
      children: content === undefined
        ? []
        : this.inlineChildren(content, options.overrides),
    });
    this.children.push(paragraph);
    return paragraph;
  }

  addBody(content: InlineContent): Paragraph {
    return this.pushParagraph(this.styleId("body"), content);
  }

  addTitleBlock(
    title: string,
    subtitle?: string,
    author?: string,
    date?: string,
  ): void {
    this.documentTitle = title;
    this.documentAuthor = author ?? "";
    this.pushParagraph(this.styleId("title"), title);
    if (subtitle) {
      this.pushParagraph(this.styleId("subtitle"), subtitle);
    }
    const metadata = [author, date].filter(Boolean).join(" · ");
    if (metadata) {
      this.pushParagraph(this.styleId("meta"), metadata);
    }
  }

  addHeading(level: number, text: string): Paragraph {
    if (![1, 2, 3, 4].includes(level)) {
      throw new Error("Only heading levels 1 through 4 are supported.");
    }
    return this.pushParagraph(this.styleId(`h${level}`), text);
  }

  addQuote(content: InlineContent): Paragraph {
    return this.pushParagraph(this.styleId("quote"), content);
  }

  addList(
    items: readonly (readonly [number, InlineContent])[],
    ordered = false,
  ): void {
    const reference = ordered ? "pilcrow-ordered" : "pilcrow-bullet";
    const instance = ++this.listSequence;
    for (const [level, content] of items) {
      this.children.push(
        new Paragraph({
          style: this.styleId("list"),
          numbering: { reference, level, instance },
          children: this.inlineChildren(content),
        }),
      );
    }
  }

  addBulletList(items: readonly InlineContent[]): void {
    this.addList(items.map((item) => [0, item] as const), false);
  }

  addNumberedList(items: readonly InlineContent[]): void {
    this.addList(items.map((item) => [0, item] as const), true);
  }

  addCodeBlock(code: string, language?: string): void {
    const lines: Array<Array<{ text: string; color?: string; italics?: boolean }>> = [[]];
    for (const segment of highlightCode(
      this.sourceTheme,
      code.replace(/\n$/, ""),
      language,
    )) {
      const parts = segment.text.split("\n");
      for (const [index, part] of parts.entries()) {
        if (index > 0) {
          lines.push([]);
        }
        if (part) {
          lines.at(-1)!.push({
            text: part,
            color: segment.category
              ? hexColor(this.theme.syntaxHighlighting[segment.category])
              : undefined,
            italics: segment.category === "comment",
          });
        }
      }
    }
    const runs = lines.flatMap((line, index) => {
      if (line.length === 0) {
        return [
          new TextRun({
            text: "",
            break: index === 0 ? undefined : 1,
            noProof: true,
          }),
        ];
      }
      return line.map((part, partIndex) => new TextRun({
        text: part.text,
        break: index > 0 && partIndex === 0 ? 1 : undefined,
        color: part.color,
        italics: part.italics,
        noProof: true,
      }));
    });
    const codeTheme = this.theme.codeBlock;
    const codeBorder = {
      sizeEighthsPt: codeTheme.borderSizeEighthsPt,
      color: codeTheme.borderColor,
    };
    const cellMargins = {
      top: codeTheme.paddingTopTwips,
      right: codeTheme.paddingRightTwips,
      bottom: codeTheme.paddingBottomTwips,
      left: codeTheme.paddingLeftTwips,
    };
    this.children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        alignment: AlignmentType.CENTER,
        borders: {
          top: border(codeBorder),
          bottom: border(codeBorder),
          left: border(codeBorder),
          right: border(codeBorder),
          insideHorizontal: { style: BorderStyle.NIL },
          insideVertical: { style: BorderStyle.NIL },
        },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                margins: cellMargins,
                shading: { fill: hexColor(codeTheme.background) },
                children: [
                  new Paragraph({
                    style: this.styleId("codeBlock"),
                    children: runs,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    );
  }

  async addFigure(
    path: string,
    caption: InlineContent,
    sizeOptions?: number | FigureSizeOptions,
  ): Promise<void> {
    const imagePath = resolve(path);
    const data = await readFile(imagePath);
    const dimensions = imageSize(data);
    if (!dimensions.width || !dimensions.height) {
      throw new Error(`Could not read image dimensions: ${imagePath}`);
    }

    const extension = extname(imagePath).toLowerCase();
    const type = extension === ".jpeg" ? "jpg" : extension.slice(1);
    if (!["png", "jpg", "gif", "bmp"].includes(type)) {
      throw new Error(`Unsupported DOCX image type: ${extension}`);
    }

    const request: FigureSizeOptions =
      typeof sizeOptions === "number"
        ? { widthMm: sizeOptions }
        : sizeOptions ?? {};
    const bounds = figureBounds(this.sourceTheme);
    const size = fitFigureSize(
      dimensions.width * (25.4 / 96),
      dimensions.height * (25.4 / 96),
      request,
      bounds.maxWidthMm,
      bounds.maxHeightMm,
    );
    const widthPx = size.widthMm * (96 / 25.4);
    const heightPx = size.heightMm * (96 / 25.4);
    this.children.push(
      new Paragraph({
        style: this.styleId("figure"),
        alignment: paragraphAlignment(
          this.sourceTheme.typography.image.align,
        ),
        spacing: { line: 240, lineRule: LineRuleType.AUTO },
        children: [
          new ImageRun({
            type: type as "png" | "jpg" | "gif" | "bmp",
            data,
            transformation: { width: widthPx, height: heightPx },
            altText: {
              name: basename(imagePath),
              title: basename(imagePath),
              description: basename(imagePath),
            },
          }),
        ],
      }),
    );
    this.pushParagraph(this.styleId("figureCaption"), caption);
  }

  async addMermaid(
    source: string,
    caption?: InlineContent,
    sizeOptions: FigureSizeOptions = {},
  ): Promise<void> {
    const asset = await ensureMermaidAsset(source, this.sourceTheme);
    const bounds = figureBounds(this.sourceTheme);
    const size = fitMermaidSize(
      asset,
      sizeOptions,
      bounds.maxWidthMm,
      bounds.maxHeightMm,
    );
    for (const warning of mermaidSizeWarnings(size, "Mermaid")) {
      console.warn(warning);
    }
    const widthPx = size.widthMm * (96 / 25.4);
    const heightPx = size.heightMm * (96 / 25.4);
    const [svg, png] = await Promise.all([
      readFile(asset.svgPath),
      readFile(asset.pngPath),
    ]);

    this.children.push(
      new Paragraph({
        style: this.styleId("figure"),
        alignment: paragraphAlignment(
          this.sourceTheme.typography.image.align,
        ),
        spacing: { line: 240, lineRule: LineRuleType.AUTO },
        children: [
          new ImageRun({
            type: "svg",
            data: svg,
            fallback: {
              type: "png",
              data: png,
            },
            transformation: {
              width: widthPx,
              height: heightPx,
            },
            altText: {
              name: "Mermaid diagram",
              title: "Mermaid diagram",
              description: "Mermaid diagram",
            },
          }),
        ],
      }),
    );
    if (caption !== undefined) {
      this.pushParagraph(this.styleId("figureCaption"), caption);
    }
  }

  addTable(
    caption: InlineContent | undefined,
    headers: readonly InlineContent[],
    rows: readonly (readonly InlineContent[])[],
  ): void {
    if (caption !== undefined) {
      this.pushParagraph(this.styleId("tableCaption"), caption);
    }

    const tableTheme = this.theme.table;
    const margins = {
      top: tableTheme.cellPaddingTwips,
      right: tableTheme.cellPaddingTwips,
      bottom: tableTheme.cellPaddingTwips,
      left: tableTheme.cellPaddingTwips,
    };
    const cellParagraph = (content: InlineContent, bold = false) =>
      new Paragraph({
        style: this.styleId("table"),
        spacing: { before: 0, after: 0 },
        children: this.inlineChildren(content, { bold }),
      });

    const headerRow = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: headers.map(
        (content) =>
          new TableCell({
            children: [cellParagraph(content, tableTheme.headerBold)],
            verticalAlign: "top",
            borders: {
              bottom: border(tableTheme.borderHeader),
            },
          }),
      ),
    });
    const dataRows = rows.map(
      (row) =>
        new TableRow({
          cantSplit: true,
          children: row.map(
            (content) =>
              new TableCell({
                children: [cellParagraph(content)],
                verticalAlign: "top",
              }),
          ),
        }),
    );

    this.children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        alignment: AlignmentType.CENTER,
        margins,
        borders: {
          top: border(tableTheme.borderTop),
          bottom: border(tableTheme.borderBottom),
          left: { style: BorderStyle.NIL },
          right: { style: BorderStyle.NIL },
          insideHorizontal: { style: BorderStyle.NIL },
          insideVertical: { style: BorderStyle.NIL },
        },
        rows: [headerRow, ...dataRows],
      }),
    );
  }

  addDisplayMath(latex: string): void {
    this.children.push(new Paragraph({
      style: this.styleId("math"),
      alignment: paragraphAlignment(
        this.sourceTheme.typography.math.displayAlign,
      ),
      spacing: { line: 240, lineRule: LineRuleType.AUTO },
      children: [new Math({ children: latexToMath(latex) })],
    }));
  }

  addRule(): void {
    this.pushParagraph(this.styleId("rule"), undefined, {
      includeIfEmpty: true,
    });
  }

  async save(path: string): Promise<string> {
    const output = resolve(path);
    const page = this.theme.page;
    const document = new Document({
      title: this.documentTitle,
      creator: this.documentAuthor,
      theme: documentTheme(this.theme),
      styles: createStyles(this.theme),
      numbering: createNumbering(this.theme),
      sections: [
        {
          properties: {
            page: {
              size: {
                width: page.widthTwips,
                height: page.heightTwips,
              },
              margin: {
                top: page.marginsTwips.top,
                right: page.marginsTwips.right,
                bottom: page.marginsTwips.bottom,
                left: page.marginsTwips.left,
              },
            },
          },
          children: this.children,
        },
      ],
    });
    await Bun.write(output, await Packer.toBuffer(document));
    return output;
  }
}
