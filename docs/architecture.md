# 技术架构

## 核心模型

Pilcrow 使用“共享主题 + 独立内容管线”：

```text
theme/theme.json
      |
      +--> CSS ----------> Markdown -> HTML -> Chromium PDF
      +--> Typst tokens --> Typst PDF
      +--> Lumis theme ---> code highlighting
      +--> DOCX styles ---> Python / TypeScript DOCX -> LibreOffice PDF
```

Markdown、Typst 和两个 DOCX builder 各自接受原生内容。共享层只提供视觉契约、
公共资产和验收工具，不把一种内容格式转换成另一种。

## 主题

`theme/theme.json` 是唯一需要手工维护的视觉源，完整 schema 位于
`theme/theme.schema.json`。它包含：

- 页面、页边距和颜色。
- 字体角色、字体 family 和引擎映射。
- 标题、正文、列表、引用、代码、表格、图片和公式的排版参数。
- 代码高亮色和 Lumis scope 映射。
- DOCX 样式 ID、语言和题注位置。

`bun run theme:generate` 生成：

```text
theme/generated/theme.css
theme/generated/theme.typ
theme/generated/lumis-theme.json
theme/generated/docx-theme.json
```

生成物提交到仓库，方便模板直接使用；`bun run theme:check` 保证它们与源文件一致。
不要手工修改生成物。

字体只是主题数据，不是项目依赖或锁文件。更改 `fontFamilies` 和 `fontRoles` 后，
生成物和检查会随当前主题更新。

## 代码高亮

四个渲染器共用 Lumis Tree-sitter 语义 scope：

```text
syntaxHighlighting + syntaxScopes
              |
       lumis-theme.json
              |
  Markdown / TypeScript / Typst / Python
```

- Markdown 使用 `@lumis-sh/markdown-it-lumis` 输出内联样式 HTML。
- TypeScript DOCX 使用 Lumis token 流生成着色 run。
- Typst 构建脚本在编译前把代码围栏转换为 Typst 着色文本。
- Python DOCX 使用 `fastpylight.tokenize()` 并读取同一份 scope 映射。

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
字体和静态化器版本，因此在字体或依赖变化后不会复用旧资产。

Markdown 将 SVG 复制到输出目录；Typst 将 fence 或 `.mmd` 调用改写为
`pilcrow-figure()`；TypeScript DOCX 使用 SVG 主图和 PNG fallback；Python DOCX
建立 PNG 显示关系后补充 `asvg:svgBlip` 和 SVG relationship。

## 图片尺寸

图片和 Mermaid 共用“等比缩放边界框”语义。TypeScript 实现在
`renderers/shared/figure-size.ts`，Python 实现在
`renderers/docx-python/pilcrow_docx/sizing.py`。

两个实现都执行：

1. 用固有尺寸和 96dpi 换算自然毫米尺寸。
2. 根据可选 `width`、`height` 计算单一缩放比例。
3. 限制在内容区安全边界内，默认不放大。
4. 输出最终显示宽高，不依赖渲染器隐式的 contain 行为。

Markdown 在 inline 解析后消费图片尺寸 token；Typst 构建脚本解析 Mermaid fence
和辅助函数参数；两个 DOCX builder 在插入图片前完成计算。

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
`bun run typst:build` 构建。脚本先处理 Mermaid，再处理代码围栏，最后调用
`typst compile --root <project-root>`。

Typst 的 `leading` 与 CSS `line-height` 不同。模板内部负责基线换算和标题间距
校准，内容文件不感知这些适配值。

## DOCX

Python 和 TypeScript builder 提供同构能力：

- 相同页面参数、样式 ID、样式显示名和标题层级。
- 相同正文、列表、引用、代码、表格和图注规格。
- 相同字体角色、图片尺寸语义和 Mermaid fallback 约定。
- 接近相同的公式能力。

正文不共享，但必须能渲染同一份语义样张。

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

支持 `CHROME_PATH`、`SOFFICE_BIN`、`TYPST_BIN`、`BUN_BIN`、
`FC_LIST_BIN` 和 `FC_MATCH_BIN`。不包含平台专用默认路径。

## 错误处理

- 当前主题声明的字体缺失：`fonts:check` 失败并列出缺失项。
- Markdown 不认识的结构：安全降级，不丢弃正文。
- 数学转换失败：指出文件、行号和公式位置。
- DOCX 命名样式缺失：立即失败。
- 外部程序缺失：报出环境变量和 `PATH` 提示。
- 图片不存在或格式不支持：构建失败。

## 验证

- `bun run check`：主题生成物、字体、Chromium 字体面和 TypeScript。
- `bun run verify`：已生成样张的页面、DOCX 样式、Mermaid 和图片尺寸契约。
- 验收从当前主题读取参数，不绑定仓库默认字体。
- DOCX 契约解压 OOXML 后检查页面、命名样式、字体槽位、编号、OMML 和图片关系。
- PDF 契约检查页面尺寸、正文基线、代码高亮和 Mermaid 资源。

验收细节以脚本为准，不用文档复制测试结果。更换字体、LibreOffice、Chromium 或
Typst 后，应重新生成样张并运行 `bun run verify`。
