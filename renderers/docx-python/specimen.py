from __future__ import annotations

from pathlib import Path

from pilcrow_docx import (
    DocumentBuilder,
    InlineCode,
    InlineMath,
    Link,
    Text,
)

PROJECT_ROOT = Path(__file__).resolve().parents[2]


def build_document(document: DocumentBuilder) -> None:
    document.add_title_block(
        "流式文档样式样张",
        "Markdown、Typst 与 DOCX 的统一视觉基线",
        "Timmy",
        "2026-11-03",
    )

    document.add_heading(1, "1 文档定位")
    document.add_body(
        "这是一份用于校准排版的语义样张。它不承担真实项目内容，只负责稳定地覆盖正文、"
        "标题、列表、引用、代码、表格、图片和数学公式。不同渲染路径分别编写自己的内容，"
        "最后比较字体、字号、行距和留白关系，而不是逐页比较分页位置。"
    )
    document.add_body(
        [
            Text(
                "正文段落默认首行缩进两个汉字，并采用两端对齐。第二段继续使用相同规格，"
                "以便观察连续段落之间是否出现多余段间距。段落内可以包含 English words、"
                "数字 1234567890、全角标点，以及 "
            ),
            InlineCode("inlineCode()"),
            Text(" 这样的行内代码。"),
        ]
    )
    document.add_body(
        [
            Text("这一段测试行内样式："),
            Text("加粗文字", bold=True),
            Text("用于强调结论，"),
            Text("italic sample", italic=True),
            Text(" 保留给西文斜体强调，"),
            Link("链接文字", "https://www.w3.org/"),
            Text("保持黑色并带下划线，行内公式 "),
            InlineMath(r"E = mc^2"),
            Text(" 与中文正文共享基线。样式不应该依赖彩色或背景块来表达层级。"),
        ]
    )

    document.add_heading(2, "1.1 标题层级")
    document.add_body(
        "二级标题用于组织章节内容。正文回到五号字、1.5 倍行距和两个字符首行缩进，"
        "标题本身不缩进。"
    )
    document.add_heading(3, "1.1.1 三级标题")
    document.add_body(
        "三级标题与正文之间保持较小但清晰的间距，并尽量跟随至少一行正文。"
    )
    document.add_heading(4, "四级标题")
    document.add_body("四级标题与正文同为五号字，通过黑体和间距建立层级。")

    document.add_heading(2, "1.2 列表")
    document.add_bullet_list(
        [
            "无序列表第一项，用于检查项目符号和正文首行。",
            "无序列表第二项，包含 English text 和数字 42。",
            "无序列表第三项，保持与正文相同的字体与行距。",
        ]
    )
    document.add_numbered_list(
        [
            "有序列表第一项。",
            "有序列表第二项。",
            "有序列表第三项。",
        ]
    )
    document.add_list(
        [
            (0, "第一级列表项"),
            (1, "第二级列表项"),
            (1, "第二级列表项"),
            (0, "第一级列表项"),
        ]
    )

    document.add_heading(2, "1.3 引用")
    document.add_quote(
        "流式排版把分页交给渲染引擎。模板只需要稳定地定义字体、字号、行距、缩进和"
        "标题层级，不通过手工换行制造版式。"
    )
    document.add_body(
        "引用结束后的正文恢复普通段落样式。首行缩进和两端对齐应继续生效。"
    )

    document.add_heading(2, "1.4 代码")
    document.add_body(
        "下面的代码块包含缩进、英文标识符和中文注释，用于检查等宽字体与代码块边框。"
    )
    document.add_code_block(
        'type RenderTarget = "markdown" | "typst" | "docx";\n'
        "\n"
        "interface BuildOptions {\n"
        "  target: RenderTarget;\n"
        "  outputDir: string;\n"
        "  strictFonts: boolean;\n"
        "}\n"
        "\n"
        "export function buildDocument(options: BuildOptions): void {\n"
        "  // 所有渲染器共用同一套样式令牌\n"
        "  const target = options.target;\n"
        "  console.log(`building ${target}`);\n"
        "}",
        "ts",
    )

    document.add_heading(2, "1.5 表格")
    document.add_table(
        "表 1：样张覆盖的三条内容路径",
        ["路径", "内容源", "主要输出"],
        [
            ["Markdown", "Markdown", "HTML、PDF"],
            ["Typst", "Typst", "PDF"],
            ["DOCX", "Python 或 TypeScript", "DOCX、PDF"],
        ],
    )
    document.add_body("表格结束后继续普通正文，检查表格前后的流式间距。")

    document.add_heading(2, "1.6 图片")
    document.add_figure(
        PROJECT_ROOT / "specimens" / "assets" / "pipeline.png",
        "图 1：三条渲染路径共享同一主题",
        width_mm=150,
        height_mm=60,
    )
    document.add_body(
        "图片在 150mm × 60mm 的边界框内等比缩放，图注位于图片下方并使用九号字。"
    )

    document.add_heading(2, "1.7 数学公式")
    document.add_body(
        [
            Text("行内公式 "),
            InlineMath(r"a^2 + b^2 = c^2"),
            Text(" 不应撑高正文行距。下面的独立公式测试分式、根号和上下标："),
        ]
    )
    document.add_display_math(r"x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}")
    document.add_body("独立公式不编号，与前后的正文保持稳定间距。")

    document.add_rule()

    document.add_heading(2, "1.8 结束检查")
    document.add_body(
        "样张到这里结束。最后一段用于确认分隔线之后的正文仍然使用相同规格，"
        "并且没有被页尾或代码块样式污染。"
    )
