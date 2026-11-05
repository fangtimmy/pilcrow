# 实施路线

## P0：文档与项目基线

状态：已完成

- 建立项目目录、Git、Bun 和 uv 元数据。
- 冻结需求、视觉规范、架构和数学策略。
- 确认文档之间没有相互冲突的决策。
- 不编写渲染器代码。

完成条件：文档能直接指导后续实现，且待验证项被明确列出。

## P1：字体预检与主题源

状态：已完成

- 实现字体检测，确认梦源宋体、梦源黑体、Liberation Serif、Liberation Sans 和
  Maple Mono NF CN 的实际 family name。
- 定义 `theme.json` schema。
- 实现 CSS、Typst、Lumis 和 DOCX 所需的最小令牌生成。
- 创建语义样张规范、Markdown 原生样张和公共测试图片。

完成条件：同一组数值可以从主题源生成到四类适配物，且字体预检结果明确。

实测映射：

```text
Liberation Serif         Liberation Serif
Liberation Sans          Liberation Sans
梦源宋体 CN              Dream Han Serif
梦源黑体 CN              Dream Han Sans
Maple Mono NF CN         Maple Mono NF
```

主题生成、严格字体检查和 TypeScript 类型检查均已通过。

## P2：Markdown 到 PDF

状态：已完成

- 使用 `markdown-it` 实现 Markdown 到语义 HTML。
- 实现屏幕预览 CSS 和 A4 打印 CSS。
- 接入 KaTeX，并将公式字体复制到输出目录。
- 使用 Playwright 控制 Chromium 输出 PDF。
- 增加 Chromium 字体面检查，验证正文 W7/W19 和标题 W8/W21。

完成条件：语义样张可生成 Markdown HTML 和 PDF，正文行距、字体和行宽符合规范。

验收结果：

- `bun run specimen:markdown` 生成 3 页 A4 PDF。
- 页面尺寸为 594.96 × 841.92pt，四边页边距 25mm。
- 正文、标题、副标题和代码分别命中预期字体；PDF 嵌入
  `DreamHanSerifCN-W7`、`DreamHanSansCN-W8`、`DreamHanSansCN-W21` 和
  `MapleMono-NF-CN-Regular`。
- 标题、列表、引用、代码、三线表、图片、图注、KaTeX 行内公式和独立公式均已
  进入样张。
- `bun run check` 同时检查主题生成物、Fontconfig、Chromium 实际字体面和
  TypeScript 类型。

## P3：Typst 模板

状态：已完成

- 实现统一入口函数和语义样式。
- 完成字体回退。
- 校准正文 leading。
- 支持列表、引用、代码、表格、图片和原生数学。

完成条件：Typst PDF 与 Markdown PDF 在元素层级和正文观感上达到接近一致。

验收结果：

- `bun run specimen:typst` 生成 3 页 A4 PDF。
- 连续正文基线间距实测约 18.9pt；代码块约为 14.25pt。
- 正文命中 `DreamHanSerifCN-W7`，正文粗体命中 W19，标题命中 W8/W21，
  代码命中 `MapleMono-NF-CN-Regular`。
- 标题、列表、引用、低饱和高亮代码、三线表、图片、图注、原生公式和分隔线均已
  进入样张。
- 表格题注与表格绑定为同一不可拆分块，避免题注落在上一页。
- Typst 编译无字体回退警告。

## P4：Python DOCX

状态：已完成

- 实现命名样式和页面设置。
- 实现正文 builder API。
- 设置中英文双字体槽位，覆盖默认主题字体。
- 支持表格、图片、图注和基本数学入口。
- 通过 LibreOffice 转 PDF。

完成条件：DOCX 可被 Word/LibreOffice 打开，关键样式与主题源一致。

验收结果：

- `bun run specimen:docx-python` 生成 3 页 A4 DOCX 和 PDF。
- `Normal` 样式使用 Liberation Serif + 梦源宋体 CN、10.5pt、378 twips 固定
  行距、420 twips 首行缩进和两端对齐；PDF 正文基线间距为 18.9pt。
- 标题样式使用 Liberation Sans + 梦源黑体 CN，标题粗体、字号和段前后距来自共享主题。
- 三个列表使用真实 Word 编号定义；表格为三线表，表格题注和后文样式正常。
- 单格表格代码框使用 Maple Mono NF CN，图片、图注和分隔线均正常。
- 二次方程公式以原生 OMML 输出；修复 `m:box` 与根指数后，分式、根号和上下标
  在 LibreOffice PDF 中完整显示。
- PDF 嵌入 Liberation Serif、Liberation Sans、Maple Mono NF CN、梦源宋体 W8/W20 和
  梦源黑体 W9/W21；无 Calibri/Carlito 回退。

## P5：TypeScript DOCX

状态：已完成

- 使用 `docx` 包复刻 Python 版的样式契约。
- 提供同构 builder API。
- 支持与 Python 版相同的内容元素。
- 通过 LibreOffice 转 PDF。

完成条件：两个 DOCX 的关键样式字段通过契约测试，PDF 观感无明显差异。

验收结果：

- `bun run specimen:docx-typescript` 生成 3 页 A4 DOCX 和 PDF。
- 页面、字体、字号、固定行距、首行缩进、标题层级、列表、代码、三线表、图片和
  分隔线与 Python 版一致。
- 使用 `docx/math` 直接生成 OMML；行内公式和独立公式均正常。
- 修复 `docx` 默认写入 `bold: false` 导致命名标题样式失效的问题。
- 两份 PDF 的正文基线均为 18.9pt，正文行长、列表缩进和分页位置接近。
- DOCX 契约检查覆盖页面尺寸、页边距、字体槽位、命名样式、默认字体、编号和
  OMML 存在性。

## P6：样张与一致性验收

状态：已完成

- 渲染四个 PDF。
- 检查正文基线、行长、首行缩进和两端对齐。
- 检查标题层级、代码、引用、表格、图片和公式。
- 记录允许的引擎差异。
- 修正行距和字体适配，不修改已确认的视觉原则。

完成条件：满足 [需求与边界](01-requirements.md) 中的全部验收标准，或明确记录例外。

验收结果：

- 四条路径均生成 3 页 A4 PDF。
- 四条路径的正文基线均约为 18.9pt，行长和 25mm 页面边距一致。
- Markdown、Typst 命中 W7/W19 与 W8/W21；DOCX 命中梦源字体主 family，
  LibreOffice 选择 W8/W20 与 W9/W21。
- 四份 PDF 均覆盖标题、正文、列表、引用、代码、三线表、图片、图注、公式和
  分隔线，没有页面溢出。
- 两份 DOCX 通过 450 项契约检查，包含页面、默认字体、命名样式、固定行距、
  字体槽位、编号、OMML、图片和 PDF 字体回退检查。
- 四份 PDF 通过统一检查，包含页数、A4 页面尺寸、正文基线、字体面和代码高亮色。
- 允许差异和剩余风险记录在 [一致性验收](06-acceptance.md)。

## P7：开箱即用封装

状态：已完成

- 提供四条路径的最小示例。
- 提供一条命令生成对应输出。
- 检查新终端中不需要手工激活环境即可运行。
- 清理不必要依赖，确认不调用系统 Python、`node`、`npm` 或 `pnpm`。
- 补充简短使用说明。

完成条件：用户放入内容后无需调整样式即可得到稳定输出。

实施记录：

- 增加 `bun run specimen:all`，按 Markdown、Typst、Python DOCX、TypeScript DOCX
  的顺序生成全部样张。
- 增加 `bun run verify`，依次执行主题、字体、TypeScript、PDF 和 DOCX 契约检查。
- README 增加首次安装、一键构建、工具/字体前置条件和所有输出文件位置。
- Python 命令继续由 `uv run` 管理项目虚拟环境，不要求手动 `source`。

验收结果：

- 在清空 `VIRTUAL_ENV` 等环境变量的新 shell 中，`bun run specimen:all` 成功生成
  全部 HTML、DOCX 和 PDF，无需手动激活 `.venv`。
- `bun run check` 全部通过，包括主题、fontconfig、Typst、Chromium 字体面和
  TypeScript 检查。
- `bun run verify` 通过，包含 84 项 PDF 检查和 450 项 DOCX 契约检查。
- 四条路径仍各输出 3 页 A4 PDF。
- 项目执行入口只使用 `bun` 和 `uv run`，未调用系统 Python、`node`、`npm` 或
  `pnpm`。

## P8：统一 Lumis 代码高亮

状态：已完成

- 将 Markdown、两个 DOCX 路径和 Typst 的手写/异构高亮器迁移到 Lumis。
- 在主题源中增加 `syntaxScopes`，生成共享 Lumis 主题。
- Markdown 使用 `@lumis-sh/markdown-it-lumis`。
- TypeScript DOCX 使用 Lumis token 流。
- Python DOCX 使用 `fastpylight.tokenize()`。
- Typst 构建脚本在编译前把 fenced code block 预处理为着色 Typst 内容。
- 移除 `highlight.js` 和 Pygments 依赖。

完成条件：四条路径在正式样张中呈现一致的注释、关键字、字符串、数字、函数、
类型和属性色，且不牺牲 3 页 A4 布局。

验收结果：

- 四份 PDF 第二页均检测到 Maple Mono 字体下的至少 6 组非黑色语法色。
- Markdown、Typst、Python DOCX 和 TypeScript DOCX 的代码块保持相同边框、
  字号和约 14.25pt 代码基线。
- `bun run verify` 通过，包含 84 项 PDF 检查和 450 项 DOCX 契约检查。

## P9：Mermaid 静态 SVG 支持

状态：已完成

- 采用 Pele 作为 Mermaid 渲染器，不使用浏览器 Mermaid.js 或 Merman。
- 建立共享静态化器，展平 CSS 变量并拒绝 `foreignObject` 和残留变量。
- 使用 Resvg 从同一静态 SVG 生成 DOCX 的 PNG fallback。
- 按源码哈希缓存 SVG、PNG 和元数据。
- 四条路径分别接入静态 SVG：Markdown `<figure>`、Typst fence 与
  `#pilcrow-mermaid("*.mmd")`、TypeScript DOCX `ImageRun` SVG fallback、
  Python DOCX `asvg:svgBlip`。
- 增加独立 Mermaid 跨路径样张和契约检查。

技术选择记录：

- Pele 输出的流程图在 Typst 和 LibreOffice 中均可正常显示。
- Merman 的 Typst 结果可用，但 LibreOffice 读取 DOCX 内嵌 SVG 时节点出现黑块，
  因此排除。
- Pele 原始 SVG 依赖 CSS 变量；必须静态化后才能可靠进入非浏览器渲染器。
- DOCX 始终保留 PNG 主关系加 SVG 扩展的结构，兼容不读取 SVG 的阅读器。

验收结果：

- `bun run specimen:mermaid` 生成四份 2 页 A4 PDF。
- Mermaid 样张覆盖横向基本流程，以及带中文判断、文字连线、回环和纵向窄版布局的
  流程图。
- Typst 样张同时覆盖内联 fence 和独立 `.mmd` 高层入口；后者适合复杂图表和复用。
- 四份输出共用同一对 SVG/PNG 哈希资产，图形几何一致。
- 用户提供的 `实验二实验报告.md` 已通过 Markdown 管线生成 8 页 A4 PDF，两个
  原生 Mermaid fence 均正常显示。
- `bun run mermaid:check` 通过 117 项检查，覆盖 HTML 资源、静态 SVG、DOCX
  SVG/PNG 关系、内容类型、页面尺寸和关键字体。
- 当前正式验收以 flowchart 为主；Pele 支持的其他图类型尚未逐一进入 LibreOffice
  视觉样张。

## P10：图片尺寸与纵向图表分页卫生

状态：已完成

- 为普通图片和 Mermaid 增加可选 `width`、`height` 边界框，统一使用毫米单位。
- 定义“等比放入边界框”的语义：单边推导另一边，双边取较小缩放比例，不拉伸。
- 共享 TypeScript 尺寸工具，并在 Python builder 中实现同构尺寸逻辑。
- Markdown 支持普通图片后的尺寸属性；独占一段时把 `alt` 自动转成图注。
- Typst `pilcrow-figure()` / `pilcrow-mermaid()` 和两个 DOCX builder 增加宽高参数。
- 对高度达到 190mm 或缩放后图中文字低于约 7pt 的 Mermaid 发出构建警告。
- Markdown 对图片前的粗体短标签增加分页粘附，减少“流程图”等导语孤行。
- 增加 `bun run figure:check`，同时检查 TypeScript/Python 尺寸语义和四路径输出。

验收结果：

- 普通图片样张统一使用 150mm × 60mm 边界，四条路径均保持 3 页 A4。
- Mermaid 样张同时覆盖双边边界和只给高度的缩放，四份 PDF 仍为 2 页 A4。
- Markdown 独立图片输出 `figure.image-figure`，`alt` 成为图注，尺寸转换为
  `max-width` / `max-height`。
- Typst 双边图片通过 `measure()` 计算自然尺寸和单一比例，编译后宽高与其余路径
  一致。
- 两份 DOCX 的实际图片显示尺寸均写入 150mm × 60mm，Mermaid 也写入显式宽高。
- `bun run mermaid:check` 通过 117 项检查，`bun run figure:check` 通过 30 项
  检查。
- 真实 `实验二实验报告.md` 的纵向 Mermaid 构建触发高度风险提示；图表仍
  按流式内容分页，不承诺压缩进上一页剩余空间。

## 暂缓能力

以下能力不进入首版：

- 页码、页眉和页脚
- 自动目录及目录页码
- 脚注、尾注
- 文献引用和参考文献
- 公式编号和交叉引用
- 多栏布局
- 封面和固定版式
- 多套主题皮肤

## 待验证项

- Microsoft Word 图形界面中的逐页人工检查。
- 求和、积分、矩阵和多行对齐公式的 LibreOffice 渲染。
- 超长代码块跨页后的边框连续性和分页表现。

## 实现顺序原则

先做主题和视觉样张，再做各渲染器；先做 Markdown 和 Typst，再做两个 DOCX；先完成
Python DOCX，再复刻到 TypeScript DOCX。不要同时开始四条路径的实现。
