# Pilcrow

Pilcrow（`¶`）是一组共享视觉主题的流式文档模板。内容可以使用 Markdown、Typst
或 TypeScript 编写，分别输出 HTML/PDF、Typst PDF 和 DOCX/PDF。

Markdown 不是其他格式的内容源。各渲染器共享主题、字体映射和验收样张，不共享
正文格式。

## 安装

需要 Bun、Typst、Chrome 或 Chromium、LibreOffice、Fontconfig 和 Poppler。

示例安装命令片段：

```sh
sudo apt install -y --no-install-recommends \
  ca-certificates curl git unzip fontconfig poppler-utils chromium libreoffice-writer
curl https://mise.run | sh
mise use -g bun@latest typst@latest
bun install
```

程序需要位于`PATH`；非标准位置可通过 `CHROME_PATH`、`SOFFICE_BIN`、`TYPST_BIN`、`FC_LIST_BIN` 和 `FC_MATCH_BIN` 指定。

默认主题使用的字体：

| 字体 | 用途 | 仓库 | 下载链接 |
| --- | --- | --- | --- |
| Liberation Serif / Liberation Sans | 西文正文和标题 | [liberationfonts/liberation-fonts](https://github.com/liberationfonts/liberation-fonts) | [liberation-fonts-ttf-2.1.5.tar.gz](https://github.com/liberationfonts/liberation-fonts/files/7261482/liberation-fonts-ttf-2.1.5.tar.gz) |
| 梦源宋体 CN / 梦源黑体 CN | 中文正文和标题 | [Pal3love/dream-han-cjk](https://github.com/Pal3love/dream-han-cjk) | [DreamHanSerifCN.zip](https://github.com/Pal3love/dream-han-cjk/releases/latest/download/DreamHanSerifCN.zip)<br>[DreamHanSansCN.zip](https://github.com/Pal3love/dream-han-cjk/releases/latest/download/DreamHanSansCN.zip) |
| Maple Mono NF CN | 行内代码和代码块 | [subframe7536/maple-font](https://github.com/subframe7536/maple-font) | [MapleMono-NF-CN.zip](https://github.com/subframe7536/maple-font/releases/latest/download/MapleMono-NF-CN.zip) |

字体不是项目锁定的资产。可以修改 [`core/fonts.ts`](core/fonts.ts) 和 `themes/*.json` 使用已有字体。

## 使用

```sh
bun run build:markdown input.md outputs/report
bun run build:markdown input.md outputs/report --html-only

bun run build:typst input.typ outputs/report.pdf

bun run build:docx content.ts output.docx --pdf
```

渲染器细节：

- [Markdown](renderers/markdown/README.md)
- [Typst](renderers/typst/README.md)
- [DOCX](renderers/docx/README.md)

## 主题和检查

`themes/*.json` 保存页面、颜色、字体角色和排版参数。默认主题是
`plain-office-cn`，另提供 `modern-web`。

```sh
bun run theme:generate
bun run check
bun run verify
```

`check` 检查主题、字体和 TypeScript。`verify` 重建两套主题样张并运行全部契约，
包括实际嵌入的 PDF 字体。

不要直接编辑 `themes/generated/`。新增字体 family 时修改 `core/fonts.ts`，只
替换内置字体时修改对应主题 JSON。样张写到 `outputs/specimens/`。

## 文档

- [视觉规范](docs/style.md)
- [技术架构](docs/architecture.md)
- [数学公式](docs/math.md)
- [主题源](themes/README.md)
- [样张说明](specimens/README.md)
