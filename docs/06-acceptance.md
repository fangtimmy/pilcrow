# 一致性验收

验收日期：2026-11-04

## 1. 构建命令

```sh
bun run specimen:markdown
bun run specimen:typst
bun run specimen:docx-python
bun run specimen:docx-typescript
bun run specimen:mermaid
bun run check
bun run pdf:check
bun run docx:check
bun run mermaid:check
bun run figure:check
```

所有命令在项目根目录执行。Python 入口由 `uv run` 调用，TypeScript 入口由
`bun run` 调用。

## 2. 输出结果

| 路径 | 页数 | PDF 页面尺寸 | 正文基线 | 公式 |
| --- | ---: | --- | ---: | --- |
| Markdown / Chromium | 3 | 594.96 × 841.92pt | 18.75pt | KaTeX |
| Typst | 3 | 595.28 × 841.89pt | 18.90pt | Typst 原生数学 |
| Python DOCX / LibreOffice | 3 | 595.30 × 841.89pt | 18.90pt | 原生 OMML |
| TypeScript DOCX / LibreOffice | 3 | 595.30 × 841.89pt | 18.90pt | 原生 OMML |

页面尺寸的少量小数差异来自浏览器、Typst 和 LibreOffice 对 A4 点的换算，不构成
版式差异。Markdown 的 18.75pt 是 Chromium 打印布局对 18.9pt 的量化结果，
与其他路径相差 0.15pt。四条路径均为单栏、四边 25mm 页边距、无页眉页脚、
无页码。

## 3. 视觉检查

四份样张均覆盖并检查了：

- 标题、副标题、作者日期元信息
- 一至四级标题
- 中文正文、西文和数字混排
- 首行缩进 2 字符、两端对齐和连续段落
- 粗体、斜体入口、行内代码和黑色下划线链接
- 无序列表、有序列表和嵌套列表
- 左侧竖线引用块
- 带低饱和语法高亮的等宽代码块
- 三线表、表头和表格题注
- 居中图片和图注
- 行内公式、独立公式、分式和根号
- 分隔线及其后的正文恢复

页面背景为白色，正文和标题为黑色；辅助线只使用代码边框 `#D0D0D0` 和分隔线
`#B0B0B0`。代码高亮使用主题固定的低饱和调色板：

| Token | 颜色 |
| --- | --- |
| 注释 | `#6E7781` |
| 关键字 | `#CF222E` |
| 字符串 | `#0A3069` |
| 数字 | `#0550AE` |
| 函数 | `#8250DF` |
| 类型 | `#953800` |
| 属性 | `#116329` |
| 元信息 | `#0969DA` |

四条路径均使用 Lumis Tree-sitter 语义作用域。Markdown 和 TypeScript DOCX
使用 JavaScript 运行时，Python DOCX 使用 `fastpylight`，Typst 在构建阶段由
Lumis 预处理器着色。`pdf:check` 还会检查每份 PDF 第二页是否实际包含
Maple Mono 字体下的多组非黑色语法色。

## 4. 字体检查

Chromium 与 Typst：

```text
正文常规    DreamHanSerifCN-W7
正文粗体    DreamHanSerifCN-W19
标题常规    DreamHanSansCN-W8
标题粗体    DreamHanSansCN-W21
代码        MapleMono-NF-CN-Regular
```

LibreOffice DOCX：

```text
正文常规    DreamHanSerifCN-W8
正文粗体    DreamHanSerifCN-W20
标题常规    DreamHanSansCN-W9
标题粗体    DreamHanSansCN-W21
代码        MapleMono-NF-CN-Regular
```

两份 DOCX 生成的 PDF 在正文和标题中嵌入 Liberation Serif、Liberation Serif
Italic、Liberation Sans、Liberation Sans Bold、Maple Mono NF CN 和梦源字体面，没有 Calibri、
Carlito 或 PingFang 回退。LibreOffice 对梦源通用 family name 选择一个相邻字重
面，属于已记录的引擎差异，不影响正文 10.5pt、标题层级、粗体和西文斜体关系。

## 5. Mermaid 跨路径验收

`bun run specimen:mermaid` 的四份 PDF 均为 2 页 A4，并覆盖两张图：

- 横向基本流程。
- 带中文判断框、文字连线、回环和纵向窄版布局的流程。

共同资产契约：

- SVG 不含 `foreignObject`、CSS 变量或页面依赖。
- SVG 根节点有明确固有宽高和 Liberation Sans + 梦源黑体字体栈。
- Markdown HTML 包含两个 `mermaid-diagram` figure，并把 SVG 复制到
  `assets/mermaid/`。
- Typst 以毫米尺寸嵌入同一 SVG，不拉伸小图。
- Typst 样张同时验证内联 Mermaid fence 和 `#pilcrow-mermaid("*.mmd", caption: ...)`
  预处理入口。
- 两份 DOCX 各包含两个 SVG 和两个 PNG fallback，`document.xml` 有
  `asvg:svgBlip`，关系表同时指向 `.svg` 和 `.png`，内容类型包含
  `image/svg+xml`。
- Mermaid 检查共 117 项，四份 PDF 的 A4 尺寸、页数和关键正文字体均通过。

用户提供的 `实验二实验报告.md` 另做真实内容验收：Markdown 管线成功生成 8 页
A4 PDF，两个 Mermaid fence 均被替换为 SVG，中文节点、判断框、连线标签和窄版
纵向布局正常。两张图分别为约 126mm × 205mm 和约 78mm × 205mm，构建均发出
“可能产生大段页前留白”的高度警告。两个粗体“流程图”导语已与对应 figure 留在
同一页，没有再形成导语孤行。

## 6. 图片尺寸验收

普通图片和 Mermaid 共用“等比缩放边界框”语义：

- 只给 `width`：高度按原比例计算。
- 只给 `height`：宽度按原比例计算。
- 两者都给：取 `min(width/naturalWidth, height/naturalHeight)`，完整放入边界框。
- 两者都不给：最大 160mm × 205mm，不放大低分辨率小图。

正式样张覆盖：

- 普通图片在四条路径中统一指定 150mm × 60mm。
- Mermaid 第一张同时指定 100mm × 30mm。
- Mermaid 第二张只指定 170mm 高度，宽度推导为约 50.1mm。
- Markdown 独立图片自动转为 `figure.image-figure`，`alt` 作为图注。
- Typst 用 `measure()` 读取图片自然尺寸并显式计算单一比例，最终宽高与其他路径
  一致。
- 两份 DOCX 的 `wp:extent` 精确写为 5,400,000 × 2,160,000 EMU。

`bun run figure:check` 通过 30 项断言，覆盖 TypeScript/Python 单边、双边和上限
语义，以及 Markdown HTML、Typst 参数和两份 DOCX 的实际尺寸。

分页卫生方面，Markdown 对“仅含粗体短标签且紧跟 figure”的段落应用
`break-after: avoid-page`，图片和题注保持在同一个不可拆分 figure 中。若图片
高度接近整页，图片仍会单独占页；这是流式排版而非题注绑定失败。高度达到 190mm
时构建会警告，避免静默接受大段页前留白。

## 7. 允许的差异

- 不同引擎的分页位置和断行不完全相同。
- Markdown 使用 KaTeX 数学字体，Typst 使用 Typst 数学字体，DOCX 使用 OMML
  数学字体。
- LibreOffice 选中的梦源常规字重比其他两条路径略重一级。
- DOCX 的标题、列表和表格由 Word 排版模型决定，字符间距与 Chromium/Typst
  存在细微差异。
- Typst 使用更窄的中文标点挤压和断行规则；样张已校准到与其他路径接近的正文
  基线、标题位置和总页数，但不保证同一段落在同一页结束。
- Lumis 的 JS 与 Python 运行时语言目录不完全相同；未知语言在 DOCX 中回退为
  纯文本，但样张使用的 TypeScript 在四条路径中均能识别。
- 代码块允许跨页；超长代码跨页后的边框连续性不在当前样张验收范围内。
- Mermaid SVG 的图形几何来自同一资产，但图中文字最终由 SVG 渲染器选择字体面。
  Typst 与 LibreOffice 可能选择不同的系统中文字体处理图表标签；这不影响正文和
  标题的字体契约。
- Pele/Resvg/LibreOffice 的抗锯齿和字形栅格化不完全相同，但图表边界和节点位置
  来自同一 SVG。
- Markdown 普通图片用 CSS 最大宽高表达边界，DOCX 和 Typst 写最终显示尺寸；
  浏览器对 SVG 的计算可能有极小的小数差异。

## 8. 剩余风险

- DOCX 已通过 LibreOffice 26.2 转 PDF；尚未在 Microsoft Word 图形界面逐页人工
  检查。OOXML 样式、字体槽位和 OMML 结构由契约脚本检查。
- 当前公式样张明确验证上下标、分式和根号。求和、积分、矩阵和多行对齐属于目标
  范围，但尚未加入正式视觉样张。
- DOCX 中的 SVG 主图和 PNG fallback 已通过 LibreOffice 与 OOXML 契约检查，
  尚未在 Microsoft Word 图形界面中逐图检查。
- 当前 Mermaid 正式样张只覆盖 flowchart；其他 Pele 支持的图类型需在新增用例时
  继续做 Typst/LibreOffice 视觉验收。
- 接近整页高的图表仍可能产生明显页前留白。当前只能警告并允许通过显式缩小尺寸
  或拆分图表解决，尚未实现整页图浮动模式。
- 更换机器、字体版本或 LibreOffice 版本后，应重新运行字体预检和本验收样张。
