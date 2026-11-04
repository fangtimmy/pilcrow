from __future__ import annotations

from pilcrow_docx import DocumentBuilder


def build_document(builder: DocumentBuilder) -> None:
    builder.add_title_block(
        "Mermaid 跨路径样张",
        "同源图表在 Markdown、Typst 与 DOCX 中的流式嵌入",
        "Timmy",
        "2026-11-04",
    )

    builder.add_heading(1, "一、技术路线")
    builder.add_body(
        "Mermaid 源码先由 Pele 转换为静态 SVG，再由各条渲染路径消费同一个自包含资源。"
        "图表保持白底黑字，不依赖浏览器脚本或页面 CSS。"
    )
    builder.add_mermaid(
        """flowchart LR
  A[中文 Mermaid] --> B[静态 SVG]
  B --> C[流式文档]""",
        "图 1：基本流程",
        width_mm=100,
        height_mm=30,
    )
    builder.add_body(
        "图表后的正文恢复正常行距、首行缩进和两端对齐。SVG 的固有宽高用于保持比例，"
        "只有超过正文宽度或页面高度时才等比缩小。"
    )

    builder.add_heading(1, "二、判断与分支")
    builder.add_body(
        "下面的流程图覆盖中文节点、判断框、带文字连线、回环和纵向窄版布局。"
    )
    builder.add_mermaid(
        """flowchart TD
  A["开始：读取一行"] --> B{"是否为空？"}
  B -- "否" --> C["处理字符"]
  C --> D{"还有输入？"}
  D -- "是" --> C
  D -- "否" --> E["输出结果"]
  B -- "是" --> E
  E --> F["结束"]""",
        "图 2：判断与回环",
        height_mm=170,
    )
    builder.add_body(
        "图表和图注都属于流式内容，不绑定固定页码。不同文档引擎可以只在分页位置上不同。"
    )
