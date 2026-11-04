# TypeScript DOCX

`docx` 实现的流式 DOCX builder。它读取
`theme/generated/docx-theme.json`，与 Python 版本共享页面、字体、字号、间距和
样式 ID。代码块通过 Lumis token 流映射到共享语法色。

## 构建样张

```bash
bun run specimen:docx-typescript
```

生成：

```text
specimens/output/specimen-docx-typescript.docx
specimens/output/specimen-docx-typescript.pdf
```

## 构建自己的文档

创建 `.ts` 文件，导出一个同步或异步的 `buildDocument(document)`：

```ts
import { DocumentBuilder, InlineMath, Text } from "./src/builder";

export function buildDocument(document: DocumentBuilder): void {
  document.addTitleBlock("文档标题", undefined, "Author", "2026-11-03");
  document.addHeading(1, "1 章节");
  document.addBody([
    new Text("正文与行内公式 "),
    new InlineMath("E = mc^2"),
    new Text("。"),
  ]);
}
```

然后运行：

```bash
bun run renderers/docx-typescript/build.ts my-document.ts output.docx --pdf
```

公式通过 `docx/math` 的原生 LaTeX 转 OMML 能力生成，不依赖 Word 公式编辑器。
PDF 由 LibreOffice headless 转换。

Mermaid 图表使用异步 API：

```ts
await document.addMermaid(
  "flowchart LR\n  A[开始] --> B[结束]",
  "图 1：程序流程",
  { widthMm: 90, heightMm: 160 },
);
```

`addMermaid()` 调用共享 Pele 管线，写入 SVG 主图和 PNG fallback。

普通图片和 Mermaid 的尺寸参数都是可选的毫米边界框：

```ts
await document.addFigure("assets/architecture.png", "图 2：系统结构", {
  widthMm: 150,
  heightMm: 60,
});
await document.addMermaid(source, "图 3：程序流程", { heightMm: 170 });
```

只给一边时按原比例推导另一边；两边都给时取较小比例完整放入；省略时默认最大
160mm × 205mm，不放大。`addFigure()` 第三个参数仍兼容原来的单个数字宽度。
纵长 Mermaid 和小字号缩放会输出构建警告。

正文使用 378 twips 固定行距，对应 18.9pt 基线。图片和独立公式段落局部使用
自动行距。内容代码中的普通 `TextRun` 不写 `bold: false`，否则会覆盖命名标题
样式的粗体。
