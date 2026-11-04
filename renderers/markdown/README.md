# Markdown 渲染器

Markdown 经 Markdown-It 生成语义 HTML，再使用 Chromium 打印为 PDF。

- 主题变量来自 `theme/generated/theme.css`
- 代码块使用 `@lumis-sh/markdown-it-lumis` 和统一的 Lumis 主题
- Markdown 数学使用 `markdown-it-texmath` + KaTeX
- KaTeX CSS 和字体会复制到输出目录的 `assets/katex/`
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
