# 主题源

`themes/<theme>.json` 是唯一需要手工维护的视觉源。不要直接编辑 `generated/`
下的文件。字体映射、Lumis scope 和 DOCX 技术标识属于共享代码，不写进主题 JSON。

当前内置主题：

- `plain-office-cn`：默认中文办公文档主题。
- `modern-web`：现代 Markdown 网页打印稿主题，正文使用 Liberation Sans 和
  梦源黑体。

```sh
bun run theme:generate
bun run theme:check
bun run fonts:check
```

每套主题生成两个引擎特有文件：

```text
generated/<theme>/theme.css
generated/<theme>/theme.typ
```

Lumis 高亮主题和 DOCX 样式由构建器从已校验的主题对象在内存中派生，不再生成
`lumis-theme.json` 或 `docx-theme.json`。

## 选择主题

三个构建器都接受 `--theme <id>`，默认是 `plain-office-cn`：

```sh
bun run build:markdown input.md outputs/report --theme modern-web
bun run build:typst input.typ outputs/report-modern-web.pdf --theme modern-web
bun run build:docx content.ts outputs/report-modern-web.docx --theme modern-web
```

输出目录不按主题分区。未显式指定输出路径时，非默认主题在文件名后追加
`-<theme>`，避免覆盖默认产物。

## 字体

字体目录位于 `core/fonts.ts`，不是项目锁定的资产：

- `FONT_FAMILIES` 定义字体在 Fontconfig、CSS、Typst 和 DOCX 中的名称与回退栈。
- 主题中的 `fontRoles` 把正文、标题和代码映射到字体 family。
- `cssAlias` / `cssFaces` 用于 Chromium 需要指定具体字面或字重的情况，普通字体
  可以不配置。
- `typstStack` 应只列当前环境实际存在的 family，避免 Typst 对缺失回退名报警。

`typstAdapter` 只保存 Typst 无法从 CSS 语义直接推导的块间距。正文、代码和表格的
行距由模板按当前字体实测行高计算，不需要在主题里重复保存。图片默认宽度和高度
边界属于通用视觉参数，保存在 `typography.image`。

使用目录中已有的字体时只改对应主题 JSON；新增字体 family 时同时修改
`core/fonts.ts`。`fonts:check` 检查整个共享目录，不要求所有主题都使用默认字体。

## 高亮

`syntaxHighlighting` 在主题中定义代码颜色；`core/lumis.ts` 把 Lumis scope 映射
到颜色类别。三条渲染路径共用这份映射。修改颜色时只改主题；修改分类时只改
共享 scope。

## 检查

- `theme:check`：所有主题的生成物与源文件一致。
- `fonts:check`：Fontconfig 和 Typst 能找到共享字体目录中的字体。
