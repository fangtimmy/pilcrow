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

#show: flow-document.with(
  title: [文档标题],
  subtitle: [副标题],
  author: [作者],
  date: [2026-11-03],
)

= 一级标题

正文段落。
```

## 辅助函数

- `flow-table(caption: ..., columns: ..., header: ..., rows: ...)`：三线表，
  题注和表格保持在同一块中，避免题注孤立在页尾。
- `flow-figure("/assets/image.svg", caption: [...])`：图片路径使用相对项目根目录
  的绝对路径。
- `flow-rule`：与 Markdown 分隔线一致的中性灰横线。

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
