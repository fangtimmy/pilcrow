# 主题源

`theme.json` 是唯一需要手工维护的视觉源。不要直接编辑 `generated/` 下的文件。

```sh
bun run theme:generate
bun run theme:check
bun run fonts:check
bun run fonts:chrome
```

生成物：

```text
generated/theme.css
generated/theme.typ
generated/lumis-theme.json
generated/docx-theme.json
```

## 字体

字体是主题数据，不是项目锁定的资产：

- `fontFamilies` 定义字体在 Fontconfig、CSS、Typst 和 DOCX 中的名称与回退栈。
- `fontRoles` 把正文、标题和代码映射到字体 family。
- `cssAlias` / `cssFaces` 用于 Chromium 需要指定具体字面或字重的情况，普通字体
  可以不配置。
- `typstStack` 应只列当前环境实际存在的 family，避免 Typst 对缺失回退名报警。

更换字体时只改 `theme.json`。`fonts:check` 以当前主题为准，不要求默认字体。

## 高亮

`syntaxHighlighting` 定义代码颜色，`syntaxScopes` 把 Lumis scope 映射到颜色类别。
三条渲染路径共用这份映射。修改颜色时只改 `syntaxHighlighting`；修改分类时只改
`syntaxScopes`。

## 检查

- `theme:check`：生成物与源文件一致。
- `fonts:check`：Fontconfig 和 Typst 能找到当前主题声明的字体。
- `fonts:chrome`：检查 `@font-face local()` 最终命中的具体字体面。
