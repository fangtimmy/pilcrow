# Pilcrow

Pilcrow 即段落符号 `¶`。这是一个面向个人长期复用的流式文档模板。内容可以分别
使用 Markdown、Typst、Python 或 TypeScript 编写，但最终输出共享同一套中文
办公文档视觉规范。

四条渲染路径均已实现。Markdown、Typst、Python DOCX 和 TypeScript DOCX
都能从同一组主题令牌生成 3 页 A4 语义样张。四条路径另有一组 Mermaid
跨路径样张，用于验证同一图表源码以静态 SVG 嵌入各文档。

## 快速开始

首次使用先安装项目依赖并创建 Python 虚拟环境：

```sh
bun install
uv sync
bun run check
```

然后一条命令生成四条路径的样张及 Mermaid 跨路径样张：

```sh
bun run specimen:all
bun run verify
```

所需系统工具为 `typst`、`fc-list`、Chromium 和 LibreOffice，所需字体为本项目
主题中列出的 Liberation Serif、Liberation Sans、Maple Mono NF CN 和梦源宋体/黑体。
`fonts:check` 检查 fontconfig 和 Typst，`fonts:chrome` 检查 Chromium 中的实际
字体面；`bun run check` 会依次执行两项检查。字体可以通过修改
`theme/theme.json` 替换。四条路径统一使用
[Lumis](https://lumis.sh/) 的 Tree-sitter 语义作用域：JavaScript/TypeScript
路径使用 Lumis 包，Python DOCX 使用其 Python 运行时 `fastpylight`，Typst 在
构建阶段由 Lumis 预处理代码块。

外部程序默认从 `PATH` 查找。需要覆盖时使用 `CHROME_PATH`、`SOFFICE_BIN`、
`TYPST_BIN` 或 `BUN_BIN`。

## 输出路径

| 路径 | 内容源 | 职责 | 输出 |
| --- | --- | --- | --- |
| Markdown | Markdown | Markdown AST、语义 HTML、打印 CSS | HTML / PDF |
| Typst | Typst | 原生 Typst 模板、字体与段落规则 | PDF |
| Python DOCX | Python builder | 命名样式、段落、表格、公式 | DOCX / PDF |
| TypeScript DOCX | TypeScript builder | 与 Python 版同构的命名样式和内容 API | DOCX / PDF |

Markdown 不是统一内容源。每个渲染器接受对应生态的原生内容，只共享视觉令牌、
样式名称、字体和验收样张。

一键构建全部样张后，文件位于：

```text
specimens/output/specimen-markdown.html
specimens/output/specimen-markdown.pdf
specimens/output/specimen-typst.pdf
specimens/output/specimen-docx-python.docx
specimens/output/specimen-docx-python.pdf
specimens/output/specimen-docx-typescript.docx
specimens/output/specimen-docx-typescript.pdf
specimens/output/specimen-mermaid-markdown.html
specimens/output/specimen-mermaid-markdown.pdf
specimens/output/specimen-mermaid-typst.pdf
specimens/output/specimen-mermaid-docx-python.docx
specimens/output/specimen-mermaid-docx-python.pdf
specimens/output/specimen-mermaid-docx-typescript.docx
specimens/output/specimen-mermaid-docx-typescript.pdf
```

## 固定约束

- 单一默认主题，不提供多套视觉皮肤。
- 只处理流式排版，不处理固定版式、复杂分页和自动交叉引用。
- 页面为白底黑字，不引入品牌色；代码使用固定的低饱和语法高亮色。
- 正文为五号字、办公文档 1.5 倍行距（18.9pt 基线）、首行缩进 2 字符、两端对齐。
- Python 统一使用 `uv`，JavaScript/TypeScript 统一使用 `bun`。
- 不通过 `md -> docx` 或 `md -> typst` 强行生成其他格式。
- Mermaid 是图表源而不是文档内容单源；四条路径使用同一份 Pele 生成的静态
  SVG，不存在 `mermaid -> markdown -> docx/typst` 的内容转换。
- 图片和 Mermaid 可选使用毫米宽高；宽高是等比缩放边界框，不拉伸图形。

## 文档

- [需求与边界](docs/01-requirements.md)
- [视觉规范](docs/02-style-spec.md)
- [技术架构](docs/03-architecture.md)
- [数学公式策略](docs/04-math.md)
- [实施路线](docs/05-roadmap.md)
- [一致性验收](docs/06-acceptance.md)
- [CI 环境准备](docs/07-ci-environment.md)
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

Mermaid fence 会替换为内嵌 SVG，语言名后的文本作为图注：

````markdown
```mermaid {width=90mm height=160mm} 图 1：程序流程
flowchart TD
  A[开始] --> B[结束]
```
````

生成的 SVG 位于输出路径同级的 `assets/mermaid/`，HTML 和 PDF 都引用本地资源。

普通图片在标准 Markdown 图片语法后追加尺寸。图片独占一段时，`alt` 文本会自动
成为图注：

```markdown
![图 2：系统结构](assets/architecture.svg){width=120mm}
```

`width` 和 `height` 只接受 `mm` 数值。只写一个时按原比例计算另一边；同时写两个
时，图片等比缩放到刚好放入该边界框。省略尺寸时默认最大为 160mm 宽、205mm 高，
且不放大原图。尺寸属性必须紧随图片或 Mermaid 信息串，代码围栏内的示例文本不会
被解析。

## Typst 使用

```sh
bun run typst:build path/to/input.typ path/to/output.pdf
```

内容文件通过 `renderers/typst/template.typ` 的 `pilcrow-document` 入口套用统一
样式。三线表、图片题注和分隔线分别使用 `pilcrow-table`、`pilcrow-figure` 和
`pilcrow-rule`。详细约束见 [Typst 渲染器](renderers/typst/README.md)。

仓库内样张：

```sh
bun run specimen:typst
```

Typst 构建脚本会把 `mermaid` fence 替换成已生成的自包含 SVG：

````markdown
```mermaid 图 1：程序流程
flowchart TD
  A[开始] --> B[结束]
```
````

fence 语言名之后的文本作为图注。也可以直接调用
`pilcrow-figure("/绝对或根目录相对路径.svg", caption: [...])`。

普通图片和 Mermaid 都可以传毫米边界框：

```typst
#pilcrow-figure(
  "/assets/architecture.svg",
  width: 120mm,
  height: 80mm,
  caption: [图 2：系统结构],
)
```

较复杂或需要复用的图表建议放在独立 `.mmd` 文件，并使用高层入口：

```typst
#pilcrow-mermaid(
  "diagrams/program-flow.mmd",
  width: 90mm,
  height: 160mm,
  caption: [图 2：程序流程],
)
```

路径相对当前 `.typ` 文件解析。构建脚本会读取 `.mmd`、调用 Pele，并把它重写成
带明确毫米宽高的 `pilcrow-figure()`。由于两种 Mermaid 写法都需要预处理，Typst
内容仍应通过 `bun run typst:build` 编译。

## Python DOCX 使用

```sh
bun run specimen:docx-python
```

自有内容模块需要导出 `build_document(document)`，再通过
`renderers/docx-python/build.py` 构建。API、公式和 LibreOffice 转换说明见
[Python DOCX 渲染器](renderers/docx-python/README.md)。

Mermaid 图表通过 `add_mermaid(source, caption, width_mm=None, height_mm=None)`
添加，例如：

```python
builder.add_mermaid(
    "flowchart LR\n  A[开始] --> B[结束]",
    "图 1：程序流程",
    width_mm=90,
    height_mm=160,
)
```

普通图片使用
`add_figure(path, caption, width_mm=120, height_mm=80)`。两个尺寸都是可选参数，
规则与 Markdown 相同。

## TypeScript DOCX 使用

```sh
bun run specimen:docx-typescript
```

自有内容模块需要导出同步或异步的 `buildDocument(document)`：

```sh
bun run renderers/docx-typescript/build.ts my-document.ts output.docx --pdf
```

详细说明见 [TypeScript DOCX 渲染器](renderers/docx-typescript/README.md)。

TypeScript builder 提供相同的异步入口：

```ts
await document.addMermaid(
  "flowchart LR\n  A[开始] --> B[结束]",
  "图 1：程序流程",
  { widthMm: 90, heightMm: 160 },
);
```

普通图片使用
`document.addFigure(path, caption, { widthMm: 120, heightMm: 80 })`。第三个参数
仍兼容原来的单个数字宽度写法。

## Mermaid 支持

Markdown、Typst、Python DOCX 和 TypeScript DOCX 共用
`renderers/shared/mermaid.ts`：

```text
Mermaid source
  -> Pele 1.13
  -> 自包含静态 SVG
  -> Markdown / Typst / DOCX
```

Pele 输出的 CSS 变量会在构建阶段展平，SVG 不包含 `foreignObject` 或
`var(--...)`。Markdown 把 SVG 复制到输出目录的 `assets/mermaid/`；Typst 支持
内联 fence 和 `#pilcrow-mermaid("*.mmd")` 两种入口；两份 DOCX 都写入 SVG 主图和
PNG fallback。生成资源按源码哈希缓存在 `outputs/cache/mermaid/`。

默认显示边界为 160mm × 205mm，不放大固有尺寸较小或分辨率较低的图。图表高度
达到 190mm 时构建会警告可能产生大段页前留白；按 14px 基础字号换算后的图中文字
低于约 7pt 时，也会警告可读性风险。显式尺寸仍受 160mm × 205mm 安全上限约束。

命令行调试单个图表：

```sh
printf 'flowchart LR\n  A[开始] --> B[结束]\n' \
  | bun run scripts/render-mermaid.ts --json
```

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

分别执行主题一致性、字体、Chromium 字体面和 TypeScript 检查时，可使用
`theme:check`、`fonts:check`、`fonts:chrome` 和 `typecheck`。

全部样张生成后，可运行：

```sh
bun run pdf:check
bun run docx:check
bun run mermaid:check
bun run figure:check
```

`pdf:check` 检查四份 PDF 的页数、A4 尺寸、正文基线和代码高亮色；`docx:check`
检查页面、命名样式、编号、原生公式、默认字体回退和两份 DOCX 的关键样式契约。
`mermaid:check` 检查 Mermaid 样张的 HTML 资源、静态 SVG、DOCX 的 SVG/PNG
关系和四份 PDF 的页面尺寸与关键字体。`figure:check` 检查两种语言实现中的尺寸
边界语义、Markdown/HTML 输出、Typst 入口参数和 DOCX 的实际显示尺寸。
