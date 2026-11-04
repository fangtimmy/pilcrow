# 一致性验收

验收日期：2026-11-04

## 1. 构建命令

```sh
bun run specimen:markdown
bun run specimen:typst
bun run specimen:docx-python
bun run specimen:docx-typescript
bun run check
bun run pdf:check
bun run docx:check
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

两份 DOCX 生成的 PDF 都嵌入 Times New Roman、Times New Roman Italic、Arial、
Arial Bold、Maple Mono NF CN 和梦源字体面，没有 Calibri、Carlito 或 PingFang
回退。LibreOffice 对梦源通用 family name 选择一个相邻字重面，属于已记录的引擎
差异，不影响正文 10.5pt、标题层级、粗体和西文斜体关系。

## 5. 允许的差异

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

## 6. 剩余风险

- DOCX 已通过 LibreOffice 26.2 转 PDF；尚未在 Microsoft Word 图形界面逐页人工
  检查。OOXML 样式、字体槽位和 OMML 结构由契约脚本检查。
- 当前公式样张明确验证上下标、分式和根号。求和、积分、矩阵和多行对齐属于目标
  范围，但尚未加入正式视觉样张。
- 更换机器、字体版本或 LibreOffice 版本后，应重新运行字体预检和本验收样张。
