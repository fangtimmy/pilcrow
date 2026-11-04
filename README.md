# Flow Doc Template

面向个人长期复用的流式文档模板。内容可以分别使用 Markdown、Typst、Python 或
TypeScript 编写，但最终输出共享同一套中文办公文档视觉规范。

四条渲染路径均已实现。Markdown、Typst、Python DOCX 和 TypeScript DOCX
都能从同一组主题令牌生成 3 页 A4 语义样张。

## 快速开始

首次使用先安装项目依赖并创建 Python 虚拟环境：

```sh
bun install
uv sync
bun run check
```

然后一条命令生成四条路径的样张：

```sh
bun run specimen:all
bun run verify
```

所需系统工具为 `typst`、`fc-list`、Chromium 和 LibreOffice，所需字体为本项目
主题中列出的 Times New Roman、Arial、Maple Mono NF CN 和梦源宋体/黑体。
`fonts:strict` 检查 fontconfig 和 Typst，`fonts:chrome` 检查 Chromium 中的实际
字体面；`bun run check` 会依次执行两项检查。四条路径统一使用
[Lumis](https://lumis.sh/) 的 Tree-sitter 语义作用域：JavaScript/TypeScript
路径使用 Lumis 包，Python DOCX 使用其 Python 运行时 `fastpylight`，Typst 在
构建阶段由 Lumis 预处理代码块。

## 输出路径

| 路径 | 内容源 | 职责 | 输出 |
| --- | --- | --- | --- |
| Markdown | Markdown | Markdown AST、语义 HTML、打印 CSS | HTML / PDF |
| Typst | Typst | 原生 Typst 模板、字体与段落规则 | PDF |
| Python DOCX | Python builder | 命名样式、段落、表格、公式 | DOCX / PDF |
| TypeScript DOCX | TypeScript builder | 与 Python 版同构的命名样式和内容 API | DOCX / PDF |

Markdown 不是统一内容源。每个渲染器接受对应生态的原生内容，只共享视觉令牌、
样式名称、字体和验收样张。

一键构建四个样张后，文件位于：

```text
specimens/output/specimen-markdown.html
specimens/output/specimen-markdown.pdf
specimens/output/specimen-typst.pdf
specimens/output/specimen-docx-python.docx
specimens/output/specimen-docx-python.pdf
specimens/output/specimen-docx-typescript.docx
specimens/output/specimen-docx-typescript.pdf
```

## 固定约束

- 单一默认主题，不提供多套视觉皮肤。
- 只处理流式排版，不处理固定版式、复杂分页和自动交叉引用。
- 页面为白底黑字，不引入品牌色；代码使用固定的低饱和语法高亮色。
- 正文为五号字、办公文档 1.5 倍行距（18.9pt 基线）、首行缩进 2 字符、两端对齐。
- Python 统一使用 `uv`，JavaScript/TypeScript 统一使用 `bun`。
- 不通过 `md -> docx` 或 `md -> typst` 强行生成其他格式。

## 文档

- [需求与边界](docs/01-requirements.md)
- [视觉规范](docs/02-style-spec.md)
- [技术架构](docs/03-architecture.md)
- [数学公式策略](docs/04-math.md)
- [实施路线](docs/05-roadmap.md)
- [一致性验收](docs/06-acceptance.md)
- [主题源说明](theme/README.md)
- [样张内容规范](specimens/content-spec.md)

实现过程中如果必须偏离文档，应先更新文档并记录原因。

## Markdown 使用

```sh
bun run markdown:build path/to/input.md path/to/output
```

第二条参数是可选的输出路径前缀，默认写到 `outputs/input`。命令同时生成
`output.html` 和 `output.pdf`，PDF 使用 A4、25mm 页边距和打印样式。数学公式使用
KaTeX；公式字体和相关资源会复制到输出目录。

仓库内样张：

```sh
bun run specimen:markdown
```

## Typst 使用

```sh
bun run typst:build path/to/input.typ path/to/output.pdf
```

内容文件通过 `renderers/typst/template.typ` 的 `flow-document` 入口套用统一
样式。三线表、图片题注和分隔线分别使用 `flow-table`、`flow-figure` 和
`flow-rule`。详细约束见 [Typst 渲染器](renderers/typst/README.md)。

仓库内样张：

```sh
bun run specimen:typst
```

## Python DOCX 使用

```sh
bun run specimen:docx-python
```

自有内容模块需要导出 `build_document(document)`，再通过
`renderers/docx-python/build.py` 构建。API、公式和 LibreOffice 转换说明见
[Python DOCX 渲染器](renderers/docx-python/README.md)。

## TypeScript DOCX 使用

```sh
bun run specimen:docx-typescript
```

自有内容模块需要导出同步或异步的 `buildDocument(document)`：

```sh
bun run renderers/docx-typescript/build.ts my-document.ts output.docx --pdf
```

详细说明见 [TypeScript DOCX 渲染器](renderers/docx-typescript/README.md)。

## 工具链

```text
Python      uv + .venv
JavaScript  bun
排版        Typst / Chromium / LibreOffice
```

禁止使用 macOS 系统 Python，禁止使用 `node`、`npm`、`pnpm` 作为项目执行入口。

## 检查

```sh
bun run check
```

分别执行主题一致性、严格字体、Chromium 字体面和 TypeScript 检查时，可使用
`theme:check`、`fonts:strict`、`fonts:chrome` 和 `typecheck`。

两个 DOCX 样张生成后，可运行：

```sh
bun run pdf:check
bun run docx:check
```

`pdf:check` 检查四份 PDF 的页数、A4 尺寸、正文基线和代码高亮色；`docx:check`
检查页面、命名样式、编号、原生公式、默认字体回退和两份 DOCX 的关键样式契约。
