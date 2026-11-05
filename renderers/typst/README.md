# Typst

模板入口是 `template.typ`。内容文件只提供元数据和正文：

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

构建：

```sh
bun run typst:build input.typ outputs/report.pdf
```

`typst:build` 使用项目根目录作为 Typst root，并在编译前完成 Mermaid 和 Lumis
代码高亮预处理。不要直接对包含 Mermaid fence 或需要高亮的源文件运行裸
`typst compile`。

## 辅助函数

- `pilcrow-table(...)`：三线表。
- `pilcrow-figure(path, width: ..., height: ..., caption: [...])`：图片。
- `pilcrow-mermaid(path, width: ..., height: ..., caption: [...])`：独立 `.mmd`。
- `pilcrow-rule`：分隔线。

图片和 Mermaid 的宽高是可选毫米边界框，规则见
[视觉规范](../../docs/style.md)。`.mmd` 路径相对当前 `.typ` 文件解析。

Typst 的 `leading` 与 CSS `line-height` 不同。模板内部校准正文基线和标题间距，
内容文件不写这些适配值。
