# 主题源

`theme.json` 是唯一需要手工维护的视觉源。以下文件由 `bun run theme:generate`
生成，不要直接编辑：

- `generated/theme.css`
- `generated/theme.typ`
- `generated/docx-theme.json`

## 检查

```sh
bun run theme:check
bun run fonts:strict
bun run fonts:chrome
```

`theme:check` 检查生成物是否与源文件一致。`fonts:strict` 检查 Fontconfig 和
Typst 是否都能找到主题声明的字体。`fonts:chrome` 使用 Chromium CDP 检查
`@font-face local()` 最终命中的 PostScript 名。

## 字体别名

同一个字体在不同引擎中可能暴露不同的 family name。当前机器的检查结果如下：

| 用途 | Fontconfig、DOCX | CSS 角色别名 | Typst |
| --- | --- | --- | --- |
| 正文中文 W7/W19 | 梦源宋体 CN | `Flow Body CJK` | Dream Han Serif |
| 标题中文 W8/W21 | 梦源黑体 CN | `Flow Heading CJK` | Dream Han Sans |
| 代码 | Maple Mono NF CN | 直接使用 | Maple Mono NF |
| 正文西文 | Times New Roman | 直接使用 | Times New Roman |
| 标题西文 | Arial | 直接使用 | Arial |

梦源字体族包含多个字重，Chromium 对裸 family name 会选择非目标字重。生成 CSS
通过 `cssFaces` 中的具体 `local()` 名称和 `postScriptName` 固定实际字体面。
Typst 的 `typstStack` 只应列出当前机器存在的 family name，因为 Typst 0.15 会对
每个缺失的回退名发出警告。
不要从字体文件名推断 family name。更换机器或字体版本后重新运行全部字体检查。
