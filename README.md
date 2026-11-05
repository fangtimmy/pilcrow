# Pilcrow

Pilcrow（`¶`）是一组共享视觉主题的流式文档模板。内容可以使用 Markdown、Typst
或 TypeScript 编写，分别输出 HTML/PDF、Typst PDF 和 DOCX/PDF。

Markdown 不是其他格式的内容源。各渲染器共享主题、样式语义和验收样张，不共享
正文格式。

## 目录

| 路径 | 职责 |
| --- | --- |
| `core/` | 主题、字体、高亮、图片尺寸和 Mermaid 的共享实现 |
| `renderers/` | Markdown、Typst 和 DOCX 三条独立渲染管线 |
| `themes/` | 手工维护的主题 JSON、schema 和生成令牌 |
| `specimens/` | 三套原生内容样张及共享资产 |
| `tests/contracts/` | 对生成产物执行的契约检查 |
| `scripts/` | 主题生成与 Mermaid 独立渲染命令 |
| `docs/` | 视觉、架构、数学和 CI 设计契约 |

## 环境要求

- JavaScript/TypeScript 使用 `bun`，禁止用 `node`、`npm` 或 `pnpm` 执行项目。
- 需要 Typst、Chrome 或 Chromium、LibreOffice、Fontconfig 和 Poppler。
- 字体由共享目录和当前主题的角色决定，项目不附带、锁定或校验字体文件。

外部程序默认从 `PATH` 查找。需要使用非标准位置时设置：

| 环境变量 | 用途 |
| --- | --- |
| `CHROME_PATH` | Chrome/Chromium 可执行文件 |
| `SOFFICE_BIN` | LibreOffice 可执行文件 |
| `TYPST_BIN` | Typst 可执行文件 |
| `FC_LIST_BIN`、`FC_MATCH_BIN` | Fontconfig 工具 |

显式 CLI 参数优先于环境变量，环境变量优先于 `PATH`。项目不包含 macOS、Linux
或其他平台的固定安装路径。

## 快速开始

```sh
bun install
bun run check
bun run specimen:all
bun run verify
```

`bun run check` 检查主题生成物、共享字体目录和 TypeScript。
`bun run verify` 检查已经生成的样张；它不会自动构建。

## 渲染器

| 路径 | 内容 | 输出 |
| --- | --- | --- |
| Markdown | Markdown + YAML front matter | HTML / PDF |
| Typst | 原生 Typst | PDF |
| TypeScript DOCX | TypeScript builder API | DOCX / PDF |

Markdown：

```sh
bun run build:markdown input.md outputs/report
bun run build:markdown input.md outputs/report --html-only
```

Typst 和 Mermaid 预处理：

```sh
bun run build:typst input.typ outputs/report.pdf
```

TypeScript DOCX：

```sh
bun run build:docx content.ts output.docx --pdf
```

各渲染器的最小入口和 API 见对应 README：

- [Markdown](renderers/markdown/README.md)
- [Typst](renderers/typst/README.md)
- [DOCX](renderers/docx/README.md)

## 主题和字体

`themes/*.json` 是页面、颜色、字体角色和排版参数的视觉源。修改后运行：

```sh
bun run theme:generate
bun run check
```

不要直接编辑 `themes/generated/`。字体目录位于 `core/fonts.ts`，主题通过
`fontRoles` 选择 family。只要目录中的 family 能被 Fontconfig 和 Typst 找到，
构建和检查就按当前主题执行。

内置主题是 `plain-office-cn` 和 `modern-web`。前者是默认中文办公文档风格，
后者提供无衬线正文、左对齐段落、带底色的行内代码和代码块，以及蓝色链接。

构建器通过 `--theme <id>` 选择主题。不同主题的输出仍写在同一目录，只有未显式
指定输出路径时才会在文件名后追加主题 ID。

共享字体目录中的 `cssAlias` 和 `cssFaces` 用于同一字体族包含多个具体字面、
需要为 Chromium 指定字重映射的情况。普通字体可以直接使用 family name。

## 输出

样张统一写到 `outputs/specimens/`，普通构建默认写到 `outputs/`。两者都不提交。
Mermaid 缓存位于 `outputs/cache/mermaid/`，缓存的哈希包含源码和主题字体。

图片与 Mermaid 使用毫米宽高作为等比缩放边界框，不拉伸图形。未指定尺寸时使用
统一安全上限；具体规则见 [视觉规范](docs/style.md)。

## 检查

```sh
bun run check       # 主题、字体、TypeScript
bun run verify      # 已生成样张的 PDF、DOCX、Mermaid、图片尺寸契约
```

验收脚本从当前主题读取页面尺寸、字体角色和排版参数，不要求仓库默认字体。更换
字体后，重新生成样张并运行 `bun run verify`。

## 文档

- [视觉规范](docs/style.md)
- [技术架构](docs/architecture.md)
- [数学公式](docs/math.md)
- [CI 环境准备](docs/ci.md)
- [主题源](themes/README.md)
- [样张说明](specimens/README.md)

`docs/` 是设计契约。改变冻结的视觉或架构决策时，先更新对应文档。
