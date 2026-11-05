import { resolve } from "node:path";

import {
  DocumentBuilder,
  InlineCode,
  InlineMath,
  Link,
  Text,
} from "../../renderers/docx/builder";
import { PROJECT_ROOT } from "../../core/theme";

export async function buildDocument(document: DocumentBuilder): Promise<void> {
  document.addTitleBlock(
    "流式文档样式样张",
    "Markdown、Typst 与 DOCX 的统一视觉基线",
    "Timmy",
    "2026-11-03",
  );

  document.addHeading(1, "1 文档定位");
  document.addBody(
    "这是一份用于校准排版的语义样张。它不承担真实项目内容，只负责稳定地覆盖正文、"
      + "标题、列表、引用、代码、表格、图片和数学公式。不同渲染路径分别编写自己的内容，"
      + "最后比较字体、字号、行距和留白关系，而不是逐页比较分页位置。",
  );
  document.addBody([
    new Text(
      "正文段落按主题定义处理缩进、对齐和段距。第二段继续使用相同规格，"
      + "以便观察连续段落之间是否符合当前主题的间距规则。段落内可以包含 English words、"
        + "数字 1234567890、全角标点，以及 ",
    ),
    new InlineCode("inlineCode()"),
    new Text(" 这样的行内代码。"),
  ]);
  document.addBody([
    new Text("这一段测试行内样式："),
    new Text("加粗文字", true),
    new Text("用于强调结论，"),
    new Text("italic sample", false, true),
    new Text(" 保留给西文斜体强调，"),
    new Link("链接文字", "https://www.w3.org/"),
    new Text("使用主题链接色，行内公式 "),
    new InlineMath("E = mc^2"),
    new Text(" 与中文正文共享基线。样式不应该依赖彩色或背景块来表达层级。"),
  ]);

  document.addHeading(2, "1.1 标题层级");
  document.addBody(
    "二级标题用于组织章节内容。正文恢复主题定义的字号、行距和缩进，"
      + "标题本身不缩进。",
  );
  document.addHeading(3, "1.1.1 三级标题");
  document.addBody(
    "三级标题与正文之间保持较小但清晰的间距，并尽量跟随至少一行正文。",
  );
  document.addHeading(4, "四级标题");
  document.addBody("四级标题与正文共享字号层级，通过字重和间距建立层级。");

  document.addHeading(2, "1.2 列表");
  document.addBulletList([
    "无序列表第一项，用于检查项目符号和正文首行。",
    "无序列表第二项，包含 English text 和数字 42。",
    "无序列表第三项，保持与正文相同的字体与行距。",
  ]);
  document.addNumberedList([
    "有序列表第一项。",
    "有序列表第二项。",
    "有序列表第三项。",
  ]);
  document.addList([
    [0, "第一级列表项"],
    [1, "第二级列表项"],
    [1, "第二级列表项"],
    [0, "第一级列表项"],
  ]);

  document.addHeading(2, "1.3 引用");
  document.addQuote(
    "流式排版把分页交给渲染引擎。模板只需要稳定地定义字体、字号、行距、缩进和"
      + "标题层级，不通过手工换行制造版式。",
  );
  document.addBody(
    "引用结束后的正文恢复普通段落样式，主题定义的缩进和对齐规则继续生效。",
  );

  document.addHeading(2, "1.4 代码");
  document.addBody(
    "下面的代码块包含缩进、英文标识符和中文注释，用于检查等宽字体与代码块边框。",
  );
  document.addCodeBlock(
    'type RenderTarget = "markdown" | "typst" | "docx";\n'
      + "\n"
      + "interface BuildOptions {\n"
      + "  target: RenderTarget;\n"
      + "  outputDir: string;\n"
      + "  strictFonts: boolean;\n"
      + "}\n"
      + "\n"
      + "export function buildDocument(options: BuildOptions): void {\n"
      + "  // 所有渲染器共用同一套样式令牌\n"
      + "  const target = options.target;\n"
      + "  console.log(`building ${target}`);\n"
      + "}",
    "ts",
  );

  document.addHeading(2, "1.5 表格");
  document.addTable(
    "表 1：样张覆盖的三条内容路径",
    ["路径", "内容源", "主要输出"],
    [
      ["Markdown", "Markdown", "HTML、PDF"],
      ["Typst", "Typst", "PDF"],
      ["DOCX", "TypeScript", "DOCX、PDF"],
    ],
  );
  document.addBody("表格结束后继续普通正文，检查表格前后的流式间距。");

  document.addHeading(2, "1.6 图片");
  await document.addFigure(
    resolve(PROJECT_ROOT, "specimens/assets/pipeline.png"),
    "图 1：三条渲染路径共享同一主题",
    { widthMm: 150, heightMm: 60 },
  );
  document.addBody(
    "图片在 150mm × 60mm 的边界框内等比缩放，图注位于图片下方并使用九号字。",
  );

  document.addHeading(2, "1.7 Mermaid");
  document.addBody(
    "Mermaid 源码先由 Pele 转换为静态 SVG，再由渲染器作为普通图片嵌入。",
  );
  await document.addMermaid(
    `flowchart LR
  A[中文 Mermaid] --> B[静态 SVG]
  B --> C[流式文档]`,
    "图 2：基本流程",
    { widthMm: 100, heightMm: 30 },
  );
  document.addBody(
    "下面的流程图覆盖中文节点、判断框、带文字连线、回环和纵向窄版布局。",
  );
  await document.addMermaid(
    `flowchart TD
  A["开始：读取一行"] --> B{"是否为空？"}
  B -- "否" --> C["处理字符"]
  C --> D{"还有输入？"}
  D -- "是" --> C
  D -- "否" --> E["输出结果"]
  B -- "是" --> E
  E --> F["结束"]`,
    "图 3：判断与回环",
    { heightMm: 170 },
  );
  document.addBody("图表和图注都属于流式内容，不绑定固定页码。");

  document.addHeading(2, "1.8 数学公式");
  document.addBody([
    new Text("行内公式 "),
    new InlineMath("a^2 + b^2 = c^2"),
    new Text(" 不应撑高正文行距。下面的独立公式测试分式、根号和上下标："),
  ]);
  document.addDisplayMath("x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}");
  document.addBody("独立公式不编号，与前后的正文保持稳定间距。");

  document.addRule();
  document.addHeading(2, "1.9 结束检查");
  document.addBody(
    "样张到这里结束。最后一段用于确认分隔线之后的正文仍然使用相同规格，"
      + "并且没有被页尾或代码块样式污染。",
  );
}
