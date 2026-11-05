# 主题源

`theme.json` 是唯一需要手工维护的视觉源。以下文件由 `bun run theme:generate`
生成，不要直接编辑：

- `generated/theme.css`
- `generated/theme.typ`
- `generated/lumis-theme.json`
- `generated/docx-theme.json`

正文行距使用办公文档语义的 1.5 倍：10.5pt 正文对应约 18.9pt 基线。
`syntaxHighlighting` 定义四条路径共享的低饱和代码高亮色，`syntaxScopes` 把
Lumis 的点分 scope 映射到这些语义类别。生成器据此产出 Lumis 主题 JSON：

- Markdown 使用 `@lumis-sh/markdown-it-lumis` 和同一份 Lumis 主题。
- TypeScript DOCX 使用 Lumis token 流生成着色 run。
- Python DOCX 使用 `fastpylight.tokenize()`，再按 `syntaxScopes` 映射颜色。
- Typst 构建脚本先用 Lumis 预处理 fenced code block，再写成 Typst 着色内容。

修改颜色时只改 `syntaxHighlighting`；修改 token 分类时只改 `syntaxScopes`，
不要在各渲染器中复制映射表。

## 检查

```sh
bun run theme:check
bun run fonts:check
bun run fonts:chrome
```

`theme:check` 检查生成物是否与源文件一致。`fonts:check` 检查 Fontconfig 和
Typst 是否都能找到主题声明的字体。`fonts:chrome` 使用 Chromium CDP 检查
`@font-face local()` 最终命中的 PostScript 名。

字体不是项目锁定的资产。可以修改 `fontFamilies` 和 `fontRoles` 使用机器上已有
的其他字体，检查命令会以当前主题为准。

## 字体别名

同一个字体在不同引擎中可能暴露不同的 family name。当前机器的检查结果如下：

| 用途 | Fontconfig、DOCX | CSS 角色别名 | Typst |
| --- | --- | --- | --- |
| 正文中文 W7/W19 | 梦源宋体 CN | `Pilcrow Body CJK` | Dream Han Serif |
| 标题中文 W8/W21 | 梦源黑体 CN | `Pilcrow Heading CJK` | Dream Han Sans |
| 代码 | Maple Mono NF CN | 直接使用 | Maple Mono NF |
| 正文西文 | Liberation Serif | 直接使用 | Liberation Serif |
| 标题西文 | Liberation Sans | 直接使用 | Liberation Sans |

梦源字体族包含多个字重，Chromium 对裸 family name 会选择非目标字重。生成 CSS
通过 `cssFaces` 中的具体 `local()` 名称和 `postScriptName` 固定实际字体面。
Typst 的 `typstStack` 只应列出当前机器存在的 family name，因为 Typst 0.15 会对
每个缺失的回退名发出警告。
不要从字体文件名推断 family name。更换机器或字体版本后重新运行全部字体检查。
