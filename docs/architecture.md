# 技术架构

## 核心模型

Pilcrow 使用“共享主题 + 独立内容管线”：

```text
themes/<theme>.json
      |
      +--> CSS ----------> Markdown -> HTML -> Chromium PDF
      +--> Typst tokens --> Typst PDF
      +--> Lumis theme ---> code highlighting
      +--> DOCX styles ---> TypeScript DOCX -> LibreOffice PDF
```

Markdown、Typst 和 TypeScript DOCX builder 各自接受原生内容。共享层只提供视觉契约、
公共资产和验收工具，不把一种内容格式转换成另一种。

## 主题

每个 `themes/<theme>.json` 是一套视觉配置，完整 schema 位于
`themes/theme.schema.json`。它只包含：

- 页面、页边距和颜色。
- 字体角色选择。
- 标题、正文、列表、引用、代码、表格、图片和公式的排版参数，包括各标题角色
  使用的字体、图片默认边界和对齐方式。
- Typst 引擎特有的块间距适配值。
- 代码高亮颜色。

跨主题完全相同的技术契约放在共享代码中：

- `core/fonts.ts`：字体 family 在 Fontconfig、CSS、Typst 和 DOCX 中的映射。
- `core/lumis.ts`：Lumis scope 到语法类别的映射。
- `renderers/docx/theme.ts`：DOCX 语言、命名样式 ID 和派生规则。

内置主题是 `plain-office-cn`（默认）和 `modern-web`。使用已有字体与共享技术契约
时，新增主题只需要增加一份 JSON 源文件；渲染器通过同一套主题类型和生成流程读取
它，不需要主题分支。

`bun run theme:generate` 生成：

```text
themes/generated/<theme>/theme.css
themes/generated/<theme>/theme.typ
```

生成物提交到仓库，方便模板直接使用；`bun run theme:check` 保证它们与源文件一致。
不要手工修改生成物。

Lumis 主题和 DOCX 样式不落盘，构建器从已校验的主题对象在内存中派生。Markdown、
Typst 和 DOCX 构建器都接受 `--theme <id>`；所有主题共用同一输出目录。未显式指定
输出路径时，非默认主题在文件名后追加 `-<theme>`，避免覆盖默认产物。

字体目录和主题选择都不是项目依赖或锁文件。更改 `core/fonts.ts` 或主题的
`fontRoles` 后，生成物和检查会随之更新。

## 代码高亮

三个渲染器共用 Lumis Tree-sitter 语义 scope：

```text
syntaxHighlighting + core/lumis.ts
                 |
          内存中的 Lumis theme
                 |
  Markdown / TypeScript / Typst
```

- Markdown 使用 `@lumis-sh/markdown-it-lumis` 输出内联样式 HTML。
- TypeScript DOCX 使用 Lumis token 流生成着色 run。
- Typst 构建脚本在编译前把代码围栏转换为 Typst 着色文本。

未知语言保留为纯文本代码块，不猜测语法。

## Mermaid

Mermaid 源码由共享的 Pele 管线生成静态 SVG 和 PNG fallback：

```text
Mermaid source
  -> Pele
  -> CSS 变量展平
  -> 自包含静态 SVG
  -> PNG fallback
  -> Markdown / Typst / DOCX
```

静态化阶段会：

- 替换 Pele 和内部 CSS 变量。
- 内联有限的样式属性。
- 写入明确宽高、字体和前景色。
- 拒绝仍含 `foreignObject` 或 CSS 变量的 SVG。
- 使用 Resvg 从同一 SVG 生成 PNG。

资产缓存在 `outputs/cache/mermaid/`。缓存哈希包含规范化源码、Pele 版本、主题
字体、主题颜色和静态化器版本，因此在字体或依赖变化后不会复用旧资产。

Markdown 将 SVG 复制到输出目录；Typst 将 fence 或 `.mmd` 调用改写为
`pilcrow-figure()`；TypeScript DOCX 使用 SVG 主图和 PNG fallback。

## 图片尺寸

图片和 Mermaid 共用“等比缩放边界框”语义，实现在
`core/figure-size.ts`。

实现执行：

1. 用固有尺寸和 96dpi 换算自然毫米尺寸。
2. 根据可选 `width`、`height` 计算单一缩放比例。
3. 限制在主题定义的宽度和高度边界内，默认不放大。
4. 输出最终显示宽高，不依赖渲染器隐式的 contain 行为。

Markdown 在 inline 解析后消费图片尺寸 token；Typst 构建脚本解析 Mermaid fence
和辅助函数参数；TypeScript DOCX builder 在插入图片前完成计算。

## Markdown

Markdown 管线是：

```text
Markdown
  -> Mermaid 预渲染
  -> Markdown AST
  -> 语义 HTML
  -> 加载本地 CSS、字体和图片
  -> Chromium 打印 PDF
```

约束：

- 使用语义 HTML 和稳定 class，不依赖浏览器默认元素样式。
- 内容区宽度由页面和页边距决定。
- 打印样式不依赖网络字体、浏览器扩展或整页脚本。
- 生成 PDF 前等待 `document.fonts.ready` 和图片加载完成。
- KaTeX 资源复制到输出目录。
- 独立图片提升为 `figure.image-figure`，`alt` 作为图注。

不引入 Paged.js。当前范围不需要页码、页眉或自动目录。

## Typst

Typst 模板提供单一文档入口，集中控制页面、段落、标题、列表、引用、代码、表格、
图片和数学。内容文件只填写元数据和正文。

Typst 本身不运行 Lumis 或 Pele，因此需要 Mermaid 或代码高亮的内容必须通过
`bun run build:typst` 构建。脚本先处理 Mermaid，再处理代码围栏，最后调用
`typst compile --root <project-root>`。

Typst 的 `leading` 与 CSS `line-height` 不同。模板内部负责基线换算和标题间距
校准，内容文件不感知这些适配值。正文、代码和表格的 `leading` 由 Typst
`measure()` 读取当前字体实际行高后计算，不写死字体系数；无法从通用排版参数推导
的块间距保存在主题的 `typstAdapter` 中。模板默认回退到 `plain-office-cn`，构建
脚本通过 `typst compile --input` 选择生成主题。

## DOCX

TypeScript builder 生成与 Markdown、Typst 对应的页面、命名样式、正文、列表、
引用、代码、表格、图片和公式规格。正文不共享，但必须能渲染同一份语义样张。

样式原则：

- 所有段落和需要的行内元素使用命名样式。
- 字号、行距和字体来自主题，不写在内容代码中。
- 显式设置文档默认字体和复杂文种槽位。
- 重写模板 `theme1.xml` 的字体方案，避免残留默认字体进入文档。
- 直接设置页面尺寸和页边距，不依赖库默认模板。
- 不创建“直接格式化”作为命名样式缺失时的后备。

TypeScript `docx` 对没有显式字重的 run 可能写入关闭粗体的属性。builder 只在
真正需要加粗时写 `bold: true`，避免覆盖标题命名样式。

DOCX 转 PDF 统一使用 LibreOffice headless，并使用临时用户配置目录避免并发锁。
LibreOffice、Word 和 Chromium 的分页和断行不保证完全相同。

## 外部程序

外部可执行文件遵循统一规则：

```text
显式 CLI 参数 > 环境变量 > PATH
```

支持 `CHROME_PATH`、`SOFFICE_BIN`、`TYPST_BIN`、`FC_LIST_BIN` 和
`FC_MATCH_BIN`。不包含平台专用默认路径。

## 错误处理

- 共享字体目录中的字体缺失：`fonts:check` 失败并列出缺失项。
- 构建产物中的字体被渲染器替换或未嵌入：PDF 契约检查失败并列出实际嵌入字体。
- Markdown 不认识的结构：安全降级，不丢弃正文。
- 数学转换失败：指出文件、行号和公式位置。
- DOCX 命名样式缺失：立即失败。
- 外部程序缺失：报出环境变量和 `PATH` 提示。
- 图片不存在或格式不支持：构建失败。

## 验证

- `bun run check`：主题生成物、字体和 TypeScript。
- `bun run verify`：先重建两套主题的样张，再检查页面、DOCX 样式、Mermaid 和
  图片尺寸契约。
- `bun run verify:artifacts`：只检查现有样张，供调试单个契约使用。
- 默认主题契约从默认主题读取参数，`modern-web` 另有一组专项契约。
- DOCX 契约解压 OOXML 后检查页面、命名样式、字体槽位、编号、OMML 和图片关系。
- PDF 契约检查页面尺寸、正文基线、代码高亮、实际嵌入字体和 Mermaid 资源；
  DOCX 文档契约负责 OOXML，转换后的字体问题由 PDF 契约覆盖。

验收细节以脚本为准，不用文档复制测试结果。更换字体、LibreOffice、Chromium 或
Typst 后直接运行 `bun run verify`。
