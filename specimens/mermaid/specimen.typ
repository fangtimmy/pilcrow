#import "../../renderers/typst/template.typ": *

#show: pilcrow-document.with(
  title: [Mermaid 跨路径样张],
  subtitle: [同源图表在 Markdown、Typst 与 DOCX 中的流式嵌入],
  author: [Timmy],
  date: [2026-11-04],
)

= 一、技术路线

Mermaid 源码先由 Pele 转换为静态 SVG，再由各条渲染路径消费同一个自包含资源。
图表保持白底黑字，不依赖浏览器脚本或页面 CSS。

```mermaid {width=100mm height=30mm} 图 1：基本流程
flowchart LR
  A[中文 Mermaid] --> B[静态 SVG]
  B --> C[流式文档]
```

图表后的正文恢复正常行距、首行缩进和两端对齐。SVG 的固有宽高用于保持比例，
显式宽高构成等比缩放边界框，不会被拉伸。

= 二、判断与分支

下面的流程图覆盖中文节点、判断框、带文字连线、回环和纵向窄版布局。

#pilcrow-mermaid(
  "judgement-loop.mmd",
  width: 60mm,
  height: 170mm,
  caption: [图 2：判断与回环],
)

图表和图注都属于流式内容，不绑定固定页码。不同文档引擎可以只在分页位置上不同。
