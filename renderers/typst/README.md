# Typst 渲染器

模板入口是 `template.typ`，内容文件只负责元数据和正文。构建时必须把项目根目录
作为 Typst root，这样主题、图片和字体引用才能稳定解析。

```sh
bun run typst:build path/to/content.typ path/to/output.pdf
bun run specimen:typst
```

最小内容：

```typst
#import "renderers/typst/template.typ": *

#show: pilcrow-document.with(
  title: [文档标题],
  subtitle: [副标题],
  author: [作者],
  date: [2026-11-03],
)

= 一级标题

正文段落。
```

## 辅助函数

- `pilcrow-table(caption: ..., columns: ..., header: ..., rows: ...)`：三线表，
  题注和表格保持在同一块中，避免题注孤立在页尾。
- `pilcrow-figure("/assets/image.svg", width: 120mm, height: 80mm, caption: [...])`：
  图片路径使用相对项目根目录的绝对路径，宽高可选。
- `pilcrow-rule`：与 Markdown 分隔线一致的中性灰横线。

`width` 和 `height` 是等比缩放边界框：模板先用 `measure()` 读取图片自然尺寸，
只给一边时自动推导另一边，两边都给时取较小比例，图形完整放入且不变形；不提供
时默认最大 160mm × 205mm，不放大小图。构建脚本中的 Mermaid 参数只接受毫米值。

构建脚本会把 `mermaid` fence 转成 `pilcrow-figure()`：

````markdown
```mermaid {width=90mm height=160mm} 图 1：程序流程
flowchart TD
  A[开始] --> B[结束]
```
````

语言名后的文本作为图注。图表由 Pele 预渲染为自包含 SVG，构建脚本按 SVG 的固有
宽高计算毫米尺寸，再用 `pilcrow-figure()` 居中嵌入。请使用 `typst:build`，不要对
含 Mermaid fence 的源文件直接执行裸 `typst compile`。

较复杂或需要复用的图表建议使用独立 `.mmd`：

```typst
#pilcrow-mermaid(
  "diagrams/program-flow.mmd",
  width: 90mm,
  height: 160mm,
  caption: [图 2：程序流程],
)
```

路径相对当前 `.typ` 文件解析，支持可选的 `width:`、`height:` 和
`caption: [Typst 内容]` 参数。
构建脚本完成 Pele 渲染后会将其重写为带毫米宽高的 `pilcrow-figure()`。普通 Typst
raw block 和 `//` 注释中的同名文本不会被扫描。

## 引擎校准

Typst 的 leading 与 CSS `line-height` 含义不同。模板内部把 10.5pt 正文的
`leading` 校准为 11.25pt，使 PDF 中连续正文基线间距约为 18.9pt。标题上下的
`block` 间距也经过 PDF 包围盒对校，不直接复用 CSS 的 margin 数值。

不要把这些数值移动到内容文件；内容文件只写语义内容。

## 代码高亮

Typst 本身不运行 Lumis。`bun run typst:build` 会先找出 fenced code block，
用 Lumis token 流生成 Typst 的着色文本，再调用 `typst compile`。因此请使用
构建脚本，不要直接对需要高亮的源文件执行裸 `typst compile`。无语言或未知
语言的代码块会保留为普通 raw block。
