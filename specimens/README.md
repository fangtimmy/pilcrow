# 语义样张

本目录用于验收不同渲染器的视觉一致性，不是统一内容源。

每个渲染器使用自己的原生内容实现同一组语义元素。内容措辞可以略有差异，但元素
类型、层级和关键文字必须覆盖 [内容规范](content-spec.md)。

## 目录约定

```text
specimens/
  assets/               公共测试图片
  markdown/             Markdown 原生样张
  typst/                Typst 原生样张
  mermaid/              Mermaid 跨路径样张和独立 .mmd
  ../renderers/docx-python/       Python DOCX 原生样张
  ../renderers/docx-typescript/   TypeScript DOCX 原生样张
  output/               本地验收产物，不提交
```

## 输出命名

```text
output/specimen-markdown.html
output/specimen-markdown.pdf
output/specimen-typst.pdf
output/specimen-docx-python.docx
output/specimen-docx-python.pdf
output/specimen-docx-typescript.docx
output/specimen-docx-typescript.pdf
output/specimen-mermaid-markdown.html
output/specimen-mermaid-markdown.pdf
output/specimen-mermaid-typst.pdf
output/specimen-mermaid-docx-python.docx
output/specimen-mermaid-docx-python.pdf
output/specimen-mermaid-docx-typescript.docx
output/specimen-mermaid-docx-typescript.pdf
```

## 验收方式

- 先检查每个输出是否完整包含所有语义元素。
- 再对比正文行长、基线距离、首行缩进和两端对齐。
- 最后对比标题、列表、引用、代码、表格、图注和公式的视觉关系。
- 允许分页位置不同，不允许明显字体、字号、行距或缩进错误。
