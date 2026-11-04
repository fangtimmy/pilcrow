# Markdown 渲染器

Markdown 经 Markdown-It 生成语义 HTML，再使用 Chromium 打印为 PDF。

- 主题变量来自 `theme/generated/theme.css`
- 代码块使用 `@lumis-sh/markdown-it-lumis` 和统一的 Lumis 主题
- Markdown 数学使用 `markdown-it-texmath` + KaTeX
- KaTeX CSS 和字体会复制到输出目录的 `assets/katex/`
- Mermaid fence 经 Pele 预渲染为静态 SVG，复制到 `assets/mermaid/`
- 相对图片路径会转换为本机绝对 `file://` URL

## 使用

```sh
bun run markdown:build input.md
bun run markdown:build input.md outputs/report
bun run markdown:build input.md outputs/report --html-only
```

默认输出到 `outputs/<input-name>.html` 和 `outputs/<input-name>.pdf`。

代码块按 fence 语言选择 Lumis parser；当前内置 JavaScript、TypeScript、
Python、JSON、YAML、Bash、CSS、HTML 和 Typst。未知语言保持为纯文本代码块。

Mermaid 使用单独预处理，不会进入 Lumis：

````markdown
```mermaid {width=90mm height=160mm} 图 1：程序流程
flowchart TD
  A[开始] --> B[结束]
```
````

fence 语言名后的文本作为图注。生成的 figure 不依赖浏览器中的 Mermaid.js。

普通图片在语法末尾追加尺寸：

```markdown
![图 2：系统结构](assets/architecture.svg){width=120mm height=80mm}
```

图片独占一段时自动输出 `<figure class="image-figure">`，`alt` 作为
`figcaption`。普通行内图片仍保持内联，不会自动提升为 figure。

## 图片尺寸

- 参数只接受正的毫米值：`width=90mm`、`height=160mm`。
- 只写一边时按原比例计算另一边；两边都写时等比放入边界框，不拉伸。
- 默认上限为 160mm × 205mm，且不放大小图。
- 尺寸属性必须紧跟图片或 Mermaid 信息串；代码围栏中的示例不会被扫描。
- 图片前的粗体短标签段落使用 `break-after: avoid-page`，减少导语孤行。

## 样张

```sh
bun run specimen:markdown
```

输出：

```text
specimens/output/specimen-markdown.html
specimens/output/specimen-markdown.pdf
```

默认使用 `/Applications/Google Chrome.app`。其他位置可通过 `CHROME_PATH` 或
`--chrome <path>` 指定。
