# Python DOCX

Python builder 读取 `theme/generated/docx-theme.json`，生成命名样式、页面设置、
真实编号列表和 DOCX 公式。

```sh
uv run python renderers/docx-python/build.py content.py output.docx --pdf
```

内容模块导出：

```python
def build_document(document: DocumentBuilder) -> None:
    document.add_title_block("文档标题", "副标题", "作者", "2026-11-03")
    document.add_heading(1, "1 章节")
    document.add_body("正文。")
```

## API

- `add_title_block`、`add_heading`
- `add_body`、`add_quote`、`add_code_block`
- `add_bullet_list`、`add_numbered_list`、`add_list`
- `add_table`、`add_figure`、`add_mermaid`、`add_rule`
- `add_display_math`

行内内容由 `Text`、`InlineCode`、`Link` 和 `InlineMath` 组合。

图片：

```python
builder.add_figure(
    "assets/figure.png",
    "图 1：系统结构",
    width_mm=150,
    height_mm=60,
)
```

Mermaid：

```python
builder.add_mermaid(
    "flowchart LR\n  A[开始] --> B[结束]",
    "图 2：程序流程",
    height_mm=170,
)
```

尺寸是可选毫米边界框，规则见 [视觉规范](../../docs/style.md)。Python 通过
`BUN_BIN` 或 `PATH` 调用共享 Mermaid 构建脚本，通过 `SOFFICE_BIN` 或 `PATH`
调用 LibreOffice 生成 PDF。

## 约束

- 所有样式来自主题，不在内容模块设置直接格式。
- 列表使用 Word 多级编号定义。
- 代码块使用表格形成边框和内边距，并通过 Lumis scope 着色。
- DOCX 优先使用原生 OMML；转换细节见 [数学公式](../../docs/math.md)。
