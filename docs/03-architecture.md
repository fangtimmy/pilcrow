# 技术架构

## 1. 核心模型

系统采用“共享设计令牌 + 独立内容渲染器”的结构：

```text
                     theme.json
                         |
       +-----------------+-----------------+
       |                 |                 |
  generated CSS    generated Typst    DOCX style contract
       |                 |                 |
Markdown -> HTML       Typst source      Python / TypeScript
       |                 |                 |
   Chromium PDF       Typst PDF       DOCX -> LibreOffice PDF
```

共享层只负责视觉契约，不负责内容转换。Markdown、Typst 和两个 DOCX builder 各自
提供适合本生态的内容 API。

## 2. 主题源文件

`theme/theme.json` 是唯一需要手工维护的样式源。顶层结构如下：

```json
{
  "page": {
    "size": "A4",
    "widthMm": 210,
    "heightMm": 297,
    "marginsMm": {
      "top": 25,
      "right": 25,
      "bottom": 25,
      "left": 25
    }
  },
  "fontFamilies": {
    "dreamHanSerif": {
      "label": "梦源宋体 CN",
      "required": true,
      "fontconfigNames": ["梦源宋体 CN", "Dream Han Serif CN"],
      "typstNames": ["Dream Han Serif"],
      "cssStack": [
        "Pilcrow Body CJK",
        "Source Han Serif SC",
        "Noto Serif CJK SC",
        "Songti SC"
      ],
      "typstStack": ["Dream Han Serif", "Songti SC"],
      "docxName": "梦源宋体 CN",
      "cssAlias": "Pilcrow Body CJK",
      "cssFaces": [
        {
          "weight": 400,
          "style": "normal",
          "postScriptName": "DreamHanSerifCN-W7",
          "sources": ["Dream Han Serif CN W7", "梦源宋体 CN W7"]
        },
        {
          "weight": 700,
          "style": "normal",
          "postScriptName": "DreamHanSerifCN-W19",
          "sources": ["Dream Han Serif CN W19", "梦源宋体 CN W19"]
        }
      ]
    }
  },
  "fontRoles": {
    "body": {
      "latin": "liberationSerif",
      "cjk": "dreamHanSerif",
      "generic": "serif"
    }
  },
  "typography": {
    "body": {
      "font": "body",
      "sizePt": 10.5,
      "lineHeight": 1.8,
      "firstLineIndentEm": 2,
      "align": "justify"
    }
  }
}
```

完整 schema 位于 `theme/theme.schema.json`，生成脚本还会执行额外的交叉引用和
必填字段校验。原则是：

- 使用物理单位和相对字号表达，不存储浏览器像素值。
- 字体分词保存西文、中文和回退列表。
- 正文组件只使用中性色；代码高亮使用固定、低饱和的 `syntaxHighlighting`
  调色板，`syntaxScopes` 把 Lumis scope 映射到调色板类别。
- 组件参数按语义角色组织。
- 不在主题文件中保存具体文档内容。

## 3. 生成物

从主题源生成四类适配物：

| 生成物 | 使用方 |
| --- | --- |
| CSS variables / print CSS | Markdown HTML 管线 |
| Typst token 文件 | Typst 模板 |
| Lumis theme JSON | Markdown、TypeScript DOCX、Typst 预处理器 |
| DOCX style specification | Python 和 TypeScript DOCX builder |

生成物由构建过程产生，不手工修改。当前仓库提交生成物，以便模板直接使用，并
通过 `bun run theme:check` 保证生成物与 `theme.json` 一致。

CSS 生成器还必须输出带具体 `local()` 字面的 `@font-face`。这是 Chromium 正确
选择梦源字体 W7、W19、W8 和 W21 的必要条件，不能只输出 family name 栈。

```text
theme/generated/theme.css
theme/generated/theme.typ
theme/generated/lumis-theme.json
theme/generated/docx-theme.json
```

### 3.1 代码高亮

代码高亮统一由 Lumis Tree-sitter 运行时产生语义 scope，不维护四套手写词法器：

```text
theme.syntaxHighlighting + theme.syntaxScopes
                  |
          lumis-theme.json
                  |
  +---------------+----------------+----------------+
  |               |                |                |
Markdown       TypeScript DOCX   Typst build    Python DOCX
markdown-it    highlightIter     preprocess     fastpylight
```

Markdown 使用 `@lumis-sh/markdown-it-lumis` 输出内联样式 HTML；TypeScript DOCX
使用 `highlightIter()` 生成着色 run；Typst 构建脚本把 fenced code block
预转换成 Typst 着色内容；Python DOCX 使用 Lumis 的 Python 运行时
`fastpylight.tokenize()`。四条路径共用同一份色板和 scope 到类别映射。

### 3.2 Mermaid 静态 SVG 管线

Mermaid 是图表源，不是文档内容的单一来源。四条路径不把 Mermaid 转成 Markdown、
Typst 或 DOCX 文本，而是共享同一个预渲染资产：

```text
Mermaid source
  -> Pele 1.13
  -> 展平 CSS 变量的静态 SVG
  -> 同源 PNG fallback
  -> Markdown / Typst / Python DOCX / TypeScript DOCX
```

共享实现位于 `renderers/shared/mermaid.ts`。Pele 生成的 `<svg>` 可能包含页面
CSS 变量和 `foreignObject`，不能直接交给 Typst 或 LibreOffice。构建阶段执行：

- 替换 `--pele-*` 和内部 `--_*` 变量为具体值。
- 内联有限的 `style` 属性，并移除根 SVG 的 `style`。
- 写入明确的 `width`、`height`、字体和前景色。
- 拒绝仍含 `foreignObject` 或 `var(--...)` 的结果。
- 使用 Resvg 从同一静态 SVG 生成 PNG fallback。

资产按规范化源码的 SHA-256 哈希缓存到 `outputs/cache/mermaid/`。缓存键同时包含
Pele 版本和静态化器版本，避免依赖升级后复用旧文件。

各路径消费方式：

- Markdown 把 `.svg` 复制到输出目录的 `assets/mermaid/`，替换 fence 为
  `<figure class="mermaid-diagram">`。
- Typst 构建脚本把 Mermaid fence 或 `#pilcrow-mermaid("*.mmd")` 替换成
  `pilcrow-figure()`，按 SVG 固有宽高计算毫米尺寸。
- TypeScript DOCX 使用 `ImageRun({ type: "svg", fallback: { type: "png" } })`。
- Python DOCX 先用 `add_picture()` 建立 PNG 显示关系，再添加
  `asvg:svgBlip` 扩展和 SVG relationship。

图表最大显示宽度为 160mm，最大高度为 205mm。只等比缩小，不放大小图。Markdown
使用 `<img>`，其他路径嵌入同一个静态 SVG，因此图形几何在各渲染器中一致；图中
文字最终命中的字体面仍可能由 SVG 渲染器决定。

### 3.3 图片尺寸边界语义

图片和 Mermaid 共用同一套尺寸语义，但没有强行共享运行时实现：

```text
Markdown / Typst / TypeScript DOCX
  -> renderers/shared/figure-size.ts

Python DOCX
  -> renderers/docx-python/pilcrow_docx/sizing.py
```

两个实现都执行：

1. 用固有像素和界面比例（96dpi）换算自然毫米尺寸。
2. 根据可选 `width`、`height` 计算单一等比缩放比例。
3. 将结果限制在 160mm × 205mm 内，且默认不放大。
4. 输出精确的显示宽高，避免依赖渲染器的隐式 contain 行为。

只指定一边时按原比例推导另一边；同时指定两边时，以 `min(width/naturalWidth,
height/naturalHeight)` 缩放，因此图像始终完整落入边界框，不会变形。Python 和
TypeScript 的尺寸契约由 `bun run figure:check` 同时验证。

Markdown 在 inline 解析后读取图片后的 `{width=... height=...}` token，并跳过
fenced code block。若图片独占一段，渲染器将其提升为 `image-figure`，以 `alt`
作为图注。Typst 构建脚本解析 Mermaid fence 信息串以及 `#pilcrow-figure()` /
`#pilcrow-mermaid()` 的毫米参数。两个 DOCX builder 在写入 `add_picture` 前即计算
最终尺寸。

Mermaid 尺寸还会触发两类构建警告：

- 显示高度达到 190mm：可能造成较大的图片前留白。
- 按 14px 基础字号计算的有效字号低于约 7pt：缩放后图中文字可能不可读。

Markdown 对“仅含粗体短标签且紧跟 figure”的段落应用 `break-after: avoid-page`。
图片与图注仍在同一个不可拆分 figure 中。这样可避免“流程图”等导语孤行，但不会
强行把接近整页高的图片压进剩余空间。

## 4. Markdown 渲染器

### 4.1 技术选择

- 运行时：Bun
- 语言：TypeScript
- Markdown：解析为 AST 后生成受控语义 HTML
- 代码高亮：`@lumis-sh/markdown-it-lumis` + 项目生成的 Lumis 主题
- 数学：KaTeX
- PDF：Playwright 控制的 Chromium
- 样式：屏幕预览 CSS 和打印 CSS 分开组织

### 4.2 渲染流程

```text
Markdown
  -> Mermaid fence 预渲染为 SVG figure
  -> Markdown AST
  -> 语义 HTML
  -> 浏览器加载本地字体和 CSS
  -> 等待字体与图片就绪
  -> Chromium 打印为 PDF
```

不引入 Paged.js。首版不需要页码、页眉和自动目录，普通打印 CSS 足以保持流式
排版。

### 4.3 HTML 约束

- 标题和正文使用语义标签，并附加稳定的 class 或 data 属性。
- 不依赖 Markdown 标签的浏览器默认样式。
- 内容区宽度完全由 A4 和页边距决定。
- 打印样式不得依赖用户机器上的浏览器扩展或网络字体。
- KaTeX 字体随模板本地提供。
- 生成 PDF 前必须等待 `document.fonts.ready` 和图片加载完成。
- 生成前通过 CDP 检查正文和标题字体面实际命中的 PostScript 名。
- 图片后的尺寸 token 在 inline 阶段消费；代码围栏中的同名文本保持原样。
- 独立图片转换为 `figure.image-figure`，`alt` 作为图注，尺寸转换为 CSS
  `max-width` / `max-height` 边界。

### 4.4 屏幕与打印

屏幕模式用于预览，可增加页面边界和外围背景；打印模式必须恢复纯白页面。屏幕
辅助背景不得进入最终 PDF。

## 5. Typst 渲染器

### 5.1 结构

Typst 模板提供一个入口函数，统一套用：

- 页面尺寸和页边距
- 正文字体和字号
- 段落行距、缩进和对齐
- 标题 show 规则
- 列表、引用、原始代码、表格和图片规则
- 数学公式规则

内容文件只负责填写元数据和正文，不重复定义样式。

Typst 不内置 Tree-sitter 运行时，因此 `bun run typst:build` 会在编译前用 Lumis
扫描 fenced code block，并生成直接可排版的 Typst 着色文本。模板只保留代码块
边框、内边距、字体和行距规则，不包含近似词法高亮器。

同一个构建脚本也会先把 `mermaid` fence 和 `#pilcrow-mermaid("*.mmd")` 转成静态
SVG，并输出带明确毫米宽高的 `pilcrow-figure()` 调用。转换顺序在 Lumis 代码块处理
之前，避免 Mermaid 被当作普通代码高亮。文件入口中的 `.mmd` 路径相对当前
`.typ` 文件解析；普通 raw block 和行注释中的同名文本不会被扫描。

`pilcrow-figure()` 同时接受可选的 `width:` 和 `height:` Typst length，但构建脚本和
文档入口只支持毫米值。模板用 `measure()` 取得图片自然尺寸，计算单一缩放比例后
显式写入最终宽度，因此双边尺寸和默认安全上限都不依赖 `fit` 的隐式布局行为。

### 5.2 字体

模板使用字体数组完成中英文回退。构建时传入项目字体目录或使用系统字体，并在
编译日志中检查缺失字体警告。

Typst 的 leading 不能直接等同于 CSS 的 1.5。实现时使用受控样张校准基线距离，
并将换算封装在模板内部，不让内容文件感知。当前校准值：

- 正文 `leading: 11.25pt`，对应约 18.9pt 基线间距。
- 代码块 `leading: 7.3pt`，对应约 14.25pt 基线间距。
- 标题字体面使用数值字重 721 命中梦源黑体 W21。
- 标题、题注和引用块的垂直间距通过 PDF 文本包围盒另行校准。

Typst 0.15 会对字体栈中不存在的 family name 逐项报警。当前主题的
`typstStack` 只列出本机实际存在的别名；更换机器后应重新运行字体预检并调整该
字段，不应依赖编译器的静默回退。

### 5.3 数学

Typst 使用原生数学语法，不要求从 Markdown 或 LaTeX 转换。原生排版是该路径的
优先能力。

## 6. DOCX 渲染器

### 6.1 双实现目标

Python 和 TypeScript 两个 builder 提供同构能力：

- 相同的页面参数
- 相同的样式 ID 和样式显示名
- 相同的标题层级
- 相同的正文、列表、引用、代码、表格和图注规格
- 相同的 Mermaid SVG 主图和 PNG fallback 约定
- 相同的毫米尺寸边界语义和 Mermaid 可读性警告
- 相同的字体映射
- 接近相同的公式能力

正文不共享。两个实现可以各自维护示例内容，但必须能渲染同一份语义样张。

### 6.2 样式原则

- 所有段落使用命名样式。
- 所有行内强调使用字符样式或最小必要属性。
- 不把字号、行距和字体散落到内容代码。
- 设置文档默认字体，覆盖模板自带的 Calibri 等默认值。
- 同时设置西文、中文和复杂文种字体槽位。
- 直接设置页面尺寸和页边距，不依赖库默认模板。

`docx`（TypeScript）会为没有显式字重的 `TextRun` 写入
`w:b w:val="false"`，从而覆盖命名段落样式中的粗体。builder 必须省略内容代码中
的 `false` 字重属性，只在真正加粗时写 `bold: true`，否则标题样式会被运行级
属性抵消。

### 6.3 一致性策略

第一版由两个库分别读取共享 DOCX 样式规范，并生成相同命名样式。契约测试至少
检查：

- 页面宽度和高度
- 页边距
- 默认字体
- 每个样式的字号、字体、行距和段间距
- 段落对齐和首行缩进
- 文档默认字体中没有 `Calibri`
- 正文没有 `asciiTheme` 等主题字体属性覆盖显式字体名
- 标题没有 DOCX 默认模板带入的彩色边框

两个 builder 都会显式设置文档默认字体，并重写模板自带的 `theme1.xml` 字体方案：
标题主题为 Liberation Sans + 梦源黑体 CN，正文主题为 Liberation Serif +
梦源宋体 CN。其他文种槽位也落到 Liberation，东亚文种槽位落到对应梦源字体，
避免模板残留的旧字体映射进入新文档。契约测试会检查主题中只出现这四个目标
family。当前不替换整个样式包，也不重写正文 XML。

LibreOffice 在打开 DOCX 时会把梦源字体的通用 family name 映射到该 family 的
默认常规面：正文实际使用 W8、正文粗体 W20，标题常规使用 W9、标题粗体 W21。
这与 Chromium 通过 `local()` 固定的 W7/W19、W8/W21 相差一个字重级别。当前接受
这一 LO/Word 字体选择差异；不把 PostScript 名写入 `w:eastAsia`，因为 LO 会将该
名称降级处理，甚至使标题黑体回退为宋体。验收必须确认主 family、字号和粗体关系
正确，并确保没有 Calibri/Carlito 回退。

### 6.4 PDF 转换

DOCX 统一通过 LibreOffice headless 转 PDF。LibreOffice 输出是视觉验收基准。
可执行文件按 `SOFFICE_BIN`、macOS 应用包、`PATH`、项目内置路径的顺序查找。
这样既允许 CI 显式覆盖，也避免误用环境注入的包装脚本。

如果 DOCX 需要交给 Word 用户，仍需接受 Word 与 LibreOffice 在断行、分页和表格
高度上的差异。首版不承诺两者 PDF 完全相同。

Python API 在 `add_figure()` / `add_mermaid()` 上接受可选的 `width_mm`、
`height_mm`。TypeScript API 接受 `{ widthMm, heightMm }`，并保留
`addFigure(path, caption, widthMm)` 的旧数字参数。两个实现都在插入图片前先把
自然尺寸和请求边界换算成最终毫米宽高，避免不同库的 `contain` 处理差异。

### 6.5 数学公式

`python-docx` 没有成熟的公式 API，npm 生态也需要额外转换。首版策略是：

- 接受独立公式 API。
- 优先转换为 Word 原生 OMML。
- 转换失败时允许输出图片。
- 不实现公式编号和引用。

详见 [数学公式策略](04-math.md)。

当前已验证的实现：

- Python：LaTeX -> MathML -> OMML，再移除转换器产生的无意义 `m:box` 并补全根式
  的隐藏次数，避免 LibreOffice 显示方框占位符。
- TypeScript：`docx/math` 的 `latexToMath()` 直接生成 OMML。
- 两条路径的分式、根号和上下标样张均能在 LibreOffice PDF 中完整显示。

## 7. 字体资产

字体文件放在项目字体目录中，或由预检脚本在系统中查找。当前机器上的五个字体
映射均已通过 Fontconfig 和 Typst 检查：

```text
Liberation Serif         Liberation Serif
Liberation Sans          Liberation Sans
梦源宋体 CN              Dream Han Serif
梦源黑体 CN              Dream Han Sans
Maple Mono NF CN         Maple Mono NF
```

字体资产需要区分：

- 可随模板分发的字体
- 只能在当前机器使用的字体
- 必须由用户自行安装的字体

仓库不应默认提交授权不明或体积过大的字体文件。构建前必须检查实际 family name，
并在日志中列出 regular/bold 实际命中的字体文件和来源。

## 8. 目录规划

```text
pilcrow/
  docs/
  theme/
    theme.json
    generated/
  fonts/
  renderers/
    shared/
    markdown/
    typst/
    docx-python/
    docx-typescript/
  specimens/
  outputs/
```

`outputs/` 只保存构建产物，不提交到 Git。各渲染器目录保存自己的原生内容示例，
不尝试从其中一份生成另外三份。

## 9. 计划中的入口

Markdown 和 Typst 路径已有可用入口：

```text
bun run markdown:build input.md [output-base]
bun run specimen:markdown
bun run typst:build input.typ [output.pdf]
bun run specimen:typst
```

其余路径的最终入口名称在实现时确定，目标体验是：

```text
uv run <python-docx-build> content.py
bun run <node-docx-build> content.ts
```

每个入口都应能指定输出目录、严格字体模式和 LibreOffice 可执行文件位置。

## 10. 错误处理

- 主字体缺失：默认警告，严格模式失败。
- Markdown 不认识的结构：保留安全降级，不静默丢弃正文。
- 数学转换失败：明确标记降级方式，并指出公式位置。
- DOCX 样式不存在：立即失败，不创建直接格式化替代样式。
- LibreOffice 不可用：DOCX 仍可生成，但 PDF 步骤失败并给出安装提示。
- 图片不存在或格式不支持：构建失败。

## 11. 测试策略

### 11.1 主题测试

- 生成物与主题源一致。
- 单位换算符合预期。
- 只包含允许的中性色和固定的语法高亮色。

### 11.2 渲染测试

- 每个渲染器都能处理完整语义样张。
- HTML PDF、Typst PDF 和两个 DOCX PDF 都能成功生成。
- Markdown 样张必须保持 A4 页面尺寸，并成功嵌入正文、标题和代码字体。
- Typst 样张必须保持 A4 页面尺寸、约 18.9pt 的正文基线间距和预期字体面。
- 文本不溢出、图片不超宽、表格不超宽。
- Markdown 和 Typst 的公式可正确显示。
- DOCX 公式至少满足已声明的支持级别。

### 11.3 视觉测试

- 对比连续正文的基线和行长。
- 对比标题字号、字重和间距。
- 对比列表、引用、代码、表格和图注的整体形状。
- 允许页面断点不同，不允许明显字号、字体或缩进错误。

### 11.4 DOCX 契约测试

解压两个生成的 DOCX，归一化后比较关键样式字段。相比直接比较整个 XML，优先
比较页面、默认字体和命名样式属性，避免库版本差异造成无关噪声。
