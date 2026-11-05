# CI 环境准备

本文面向准备或排查 CI 环境的 agent。它描述能力要求，不提供唯一安装方案，也不
包含平台专用脚本。

## 目标

在无图形界面的 CI 中完成：

```sh
bun run verify
```

构建不需要常驻服务或对外监听端口。JavaScript/TypeScript 必须由 Bun 执行。

## 必需命令

| 命令 | 用途 |
| --- | --- |
| `bun` | 项目工具链和依赖 |
| `typst` | Typst PDF |
| Chrome 或 Chromium | Markdown PDF |
| `soffice` 或 `libreoffice` | DOCX 转 PDF |
| `fc-list`、`fc-match` | 字体发现和匹配 |
| `pdfinfo`、`pdftotext`、`pdftohtml`、`pdffonts` | PDF 契约检查 |
| `unzip` | 读取 DOCX OOXML |

`git`、`curl` 等基础工具由 CI 镜像提供即可。Chromium 需要能在 headless 模式启动。

## 工具路径

程序默认从 `PATH` 查找。非标准位置使用环境变量：

```sh
export CHROME_PATH=/path/to/chrome
export SOFFICE_BIN=/path/to/soffice
export TYPST_BIN=/path/to/typst
export FC_LIST_BIN=/path/to/fc-list
export FC_MATCH_BIN=/path/to/fc-match
```

显式 CLI 参数优先于环境变量。只有确实需要覆盖时才设置，不要把某个操作系统或
发行版的安装路径写进项目配置。

## 字体

字体由共享的 `core/fonts.ts` 目录决定，主题通过 `fontRoles` 选择 family。项目
不附带字体、不锁定字体版本、不校验字体哈希，也不要求必须使用默认字体。

准备步骤：

1. 读取 `core/fonts.ts` 中的 `fontconfigNames` 和 `typstNames`。
2. 安装这些 family，或修改字体目录和主题角色，改用 CI 镜像已有的字体。
3. 刷新 Fontconfig 缓存。
4. 运行 `bun run fonts:check`。

`fonts:check` 会列出 Fontconfig 和 Typst 的匹配结果。缺失时失败，不使用静默
fallback 掩盖问题。

自定义字体时，同时修改字体目录和 `fontRoles`，确保正文、标题和代码角色仍指向
存在的 family。DOCX 使用 `docxName`，CSS 使用 `cssStack`，Typst 使用
`typstStack`。

构建完成后，PDF 契约还会通过 `pdffonts` 检查主题声明的字体是否实际嵌入产物。
这覆盖 Chromium 和 LibreOffice 对 `local()`、CJK 字体和字体替换的不同处理，不能
由 Fontconfig 检查替代。

## 安装项目依赖

```sh
bun install --frozen-lockfile
```

CI 应固定 Bun、Typst、Chrome 和 LibreOffice 的版本或基础镜像，以便
复现结果。具体版本由 CI 配置负责，项目文档不替代镜像版本管理。

## 验收

```sh
bun run fonts:check
bun run check
bun run verify
```

成功条件：

- `fonts:check` 能找到共享字体目录中的全部字体。
- `check` 无失败。
- `verify` 从当前源码重建两套主题样张，并全部检查通过。
- 构建过程没有字体、图片或资源缺失警告。

`verify` 自带重新构建，不需要先单独运行 `specimen:all`。

## Agent 禁止事项

- 不使用 `node`、`npm` 或 `pnpm` 执行项目。
- 不把字体文件提交到仓库或普通构建产物。
- 不通过修改测试来接受缺失字体或静默 fallback。
- 不添加平台专用的硬编码可执行文件路径。
- 不把 CI 安装步骤写成项目运行时的隐式依赖。
- 不在 `themes/generated/` 中手工修补生成物。
- 不用 `verify:artifacts` 的结果代替完整的 `verify`。
