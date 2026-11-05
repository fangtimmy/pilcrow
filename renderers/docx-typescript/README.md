# TypeScript DOCX

TypeScript builder 从 `themes/<theme>.json` 在内存中派生 DOCX 样式，生成与
Markdown、Typst 对应的页面、样式 ID、字体角色和排版参数。

```sh
bun run renderers/docx-typescript/build.ts content.ts output.docx --pdf
bun run renderers/docx-typescript/build.ts content.ts output-modern-web.docx --theme modern-web
```

内容模块导出同步或异步的 `buildDocument`：

```ts
import { DocumentBuilder, InlineMath, Text } from "./src/builder";

export async function buildDocument(document: DocumentBuilder): Promise<void> {
  document.addTitleBlock("文档标题", "副标题", "作者", "2026-11-03");
  document.addHeading(1, "1 章节");
  document.addBody([
    new Text("正文与行内公式 "),
    new InlineMath("E = mc^2"),
    new Text("。"),
  ]);
}
```

图片和 Mermaid 的尺寸是可选毫米边界框：

```ts
await document.addFigure("assets/figure.png", "图 1：系统结构", {
  widthMm: 150,
  heightMm: 60,
});

await document.addMermaid(
  "flowchart LR\n  A[开始] --> B[结束]",
  "图 2：程序流程",
  { heightMm: 170 },
);
```

具体尺寸语义见 [视觉规范](../../docs/style.md)。`addFigure()` 也兼容单个数字宽度
参数。

PDF 通过 `SOFFICE_BIN` 或 `PATH` 中的 LibreOffice 生成。公式使用 `docx/math`
转换为 OMML。内容代码不写字号、行距或字体；这些值来自命名样式。
