# Python DOCX 渲染器

使用 `python-docx` 读取 `theme/generated/docx-theme.json`，创建命名段落样式、
字符样式、页面设置和真实编号列表。公式通过 LaTeX -> MathML -> OMML 转成
Word 原生公式。

```sh
uv run python renderers/docx-python/build.py \
  renderers/docx-python/specimen.py \
  specimens/output/specimen-docx-python.docx \
  --pdf
```

内容模块必须提供：

```python
def build_document(document: DocumentBuilder) -> None:
    ...
```

## API

- `add_title_block`、`add_heading`
- `add_body`、`add_quote`、`add_code_block`
- `add_bullet_list`、`add_numbered_list`、`add_list`
- `add_table`、`add_figure`、`add_mermaid`、`add_rule`
- `add_display_math`

行内内容由 `Text`、`InlineCode`、`Link` 和 `InlineMath` 组合。

Mermaid 图表由共享 Pele 管线生成静态 SVG 和 PNG：

```python
builder.add_mermaid(
    "flowchart LR\n  A[开始] --> B[结束]",
    "图 1：程序流程",
    width_mm=90,
    height_mm=160,
)
```

DOCX 中 PNG 是通用显示关系，SVG 通过 `asvg:svgBlip` 作为首选图像写入。

普通图片和 Mermaid 都支持可选 `width_mm`、`height_mm`：

```python
builder.add_figure("assets/architecture.png", "图 2：系统结构",
                   width_mm=150, height_mm=60)
builder.add_mermaid(source, "图 3：程序流程", height_mm=170)
```

宽高是等比缩放边界框，不是拉伸目标。只给一边时按原比例推导另一边；两边都给时
取较小比例完整放入；省略时默认最大 160mm × 205mm，不放大小图。纵长 Mermaid
会发出分页留白警告，缩放后图中文字低于约 7pt 时会发出可读性警告。

## 约束

- 页面尺寸、页边距、字体和命名样式全部来自生成的主题，不在内容模块重复设置。
- 列表使用 Word 多级编号定义，不用手工输入项目符号。
- 表格使用三线边框，题注样式带 `keepNext`。
- 代码块使用单格表格形成完整边框和内边距，文字样式为 `PilcrowCode`。
- 代码块通过 `fastpylight.tokenize()` 生成 Lumis scope，再映射到共享语法色。
- 正文使用 378 twips 固定行距，使 PDF 基线为 18.9pt；图片和独立公式段落局部
  使用自动行距，避免裁切。
- OMML 输出会展开转换器的 `m:box` 行容器，并为平方根补全隐藏次数，保证
  LibreOffice 正常显示。
- Mermaid 构建通过 `bun run scripts/render-mermaid.ts --json` 调用共享渲染器；
  Python 进程不自行解析 Mermaid。
- PDF 转换通过 LibreOffice headless 完成，并使用临时用户配置目录避免锁冲突。
