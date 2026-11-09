# Markdown

Markdown 经 Markdown-It 生成语义 HTML，再由 Chromium 打印为 PDF。

- 样式来自 `themes/generated/<theme>/theme.css`。
- 代码块使用统一 Lumis 主题。
- 已注册的语言：`javascript` / `typescript` / `python` / `json` / `yaml` / `bash` /
  `c` / `cpp` / `css` / `html` / `typst`（`c++`、`cc`、`cxx`、`hpp` 归到 `cpp`）。
  其它语言按纯文本代码块输出。
- 数学使用 KaTeX，字体和 CSS 复制到输出目录。
- Mermaid fence 预渲染为静态 SVG。
- 相对图片路径转换为本地 `file://` URL。

## 使用

```sh
bun run build:markdown input.md
bun run build:markdown input.md outputs/report
bun run build:markdown input.md outputs/report --html-only
bun run build:markdown input.md outputs/report-modern-web --theme modern-web
```

默认输出到 `outputs/<input-name>.html` 和 `.pdf`。Chrome 从 `CHROME_PATH`、
`--chrome <path>` 或 `PATH` 获取。非默认主题在未指定输出路径时使用
`outputs/<input-name>-<theme>.html` 和 `.pdf`。

## Mermaid

````markdown
```mermaid {width=90mm height=160mm} 图 1：程序流程
flowchart TD
  A[开始] --> B[结束]
```
````

语言名后的文本作为图注。生成的 figure 不依赖浏览器中的 Mermaid.js。

## 图片

```markdown
![图 2：系统结构](assets/architecture.svg){width=120mm height=80mm}
```

图片独占一段时，`alt` 作为图注；行内图片保持内联。尺寸语义见
[视觉规范](../../docs/style.md)。

代码围栏中的尺寸示例不会被解析。未知语言保留为纯文本代码块。
