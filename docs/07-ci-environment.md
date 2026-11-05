# CI 环境准备（AI Agent）

本文面向负责准备或排查 CI 环境的 AI agent。它定义目标环境、依赖来源、
安装步骤和验收标准。当前只记录目标态，不提供安装脚本。

## 1. 目标

- 在 Linux x86_64 上执行全部构建和验收，不启动常驻服务。
- 使用 Bun、uv 和锁定版本的工具链。
- Chrome、LibreOffice 和基础字体使用系统包管理器。
- 梦源字体和 Maple Mono 从上游 Release 获取，并按 SHA-256 校验。
- 不安装或分发专有字体。

目标字体栈：

```text
正文    Liberation Serif + 梦源宋体 CN
标题    Liberation Sans + 梦源黑体 CN
代码    Maple Mono NF CN
```

## 2. 固定版本

| 工具 | 版本 |
| --- | --- |
| Bun | `1.4.4` |
| uv | `0.13.6` |
| Python | `3.14.7`，必须由 uv 管理 |
| Typst | `0.15.1` |
| Chrome | 发行版稳定版；固定 CI base image |
| LibreOffice | 发行版 `libreoffice-writer`；固定 CI base image |

不要使用 `latest`，不要用 Node.js、npm、pnpm 替代 Bun，也不要调用系统 Python。

## 3. 系统依赖

Debian/Ubuntu 基础依赖：

```sh
sudo apt-get update
sudo apt-get install -y \
  ca-certificates curl git unzip xz-utils \
  fontconfig poppler-utils \
  google-chrome-stable libreoffice-writer \
  fonts-liberation
```

用途：

- `google-chrome-stable`：Markdown HTML 转 PDF、Chromium 字体面检查。
- `libreoffice-writer`：Python/TypeScript DOCX 转 PDF。
- `poppler-utils`：`pdfinfo`、`pdftotext`、`pdffonts`。
- `fontconfig`：`fc-list`、`fc-match`，并为 Chrome、LibreOffice 和 Typst 提供字体。
- `unzip`：解压字体 Release。
- `fonts-liberation`：Liberation Serif 和 Liberation Sans。

如果基础镜像没有 Chrome，使用 Google 官方 APT 仓库或带 Chrome 的固定镜像。
不要用 Chromium 随意替代，否则 PDF 可能有细微差异。

不要安装 `ttf-mscorefonts-installer`。

## 4. 安装 Bun、uv、Python 和 Typst

```sh
mkdir -p "$HOME/.local/bin"

curl -fsSL https://bun.sh/install | bash -s "bun-v1.4.4"
curl -LsSf https://astral.sh/uv/0.13.6/install.sh | sh

export PATH="$HOME/.bun/bin:$HOME/.local/bin:$PATH"

uv python install 3.14.7
```

安装 Typst：

```sh
TYPST_VERSION=0.15.1
TYPST_ARCHIVE="typst-x86_64-unknown-linux-musl.tar.xz"
TYPST_SHA256="a6d077d0a95eed5a2eba715b2dae06be954f624ccbf85758a03f389ded33118c"
TYPST_URL="https://github.com/typst/typst/releases/download/v${TYPST_VERSION}/${TYPST_ARCHIVE}"

curl -fL --retry 3 "$TYPST_URL" -o "/tmp/${TYPST_ARCHIVE}"
echo "${TYPST_SHA256}  /tmp/${TYPST_ARCHIVE}" | sha256sum -c -
tar -xJf "/tmp/${TYPST_ARCHIVE}" -C /tmp
install -m 0755 "/tmp/typst-x86_64-unknown-linux-musl/typst" \
  "$HOME/.local/bin/typst"
```

确认版本：

```sh
bun --version
uv --version
uv python find --managed-python 3.14.7
typst --version
google-chrome --version
libreoffice --version
```

## 5. 安装梦源字体与 Maple Mono

字体缓存放在：

```text
$HOME/.cache/pilcrow/fonts
```

用户字体目录放在：

```text
$HOME/.local/share/fonts/pilcrow
```

### 5.1 梦源宋体与梦源黑体

固定版本：

```text
dream-3.03-sans-2.005-serif-2.003
```

只安装以下四个字面：

```text
DreamHanSerifCN-W7.ttf
DreamHanSerifCN-W19.ttf
DreamHanSansCN-W8.ttf
DreamHanSansCN-W21.ttf
```

```sh
FONT_CACHE="$HOME/.cache/pilcrow/fonts"
FONT_DIR="$HOME/.local/share/fonts/pilcrow"
DREAM_TAG="dream-3.03-sans-2.005-serif-2.003"
DREAM_BASE="https://github.com/Pal3love/dream-han-cjk/releases/download/${DREAM_TAG}"

mkdir -p "$FONT_CACHE" "$FONT_DIR"

curl -fL --retry 3 \
  "${DREAM_BASE}/DreamHanSerifCN.zip" \
  -o "$FONT_CACHE/DreamHanSerifCN.zip"
curl -fL --retry 3 \
  "${DREAM_BASE}/DreamHanSansCN.zip" \
  -o "$FONT_CACHE/DreamHanSansCN.zip"

echo "6799dcf27b26306b54e862bc00903fbd738c435701a2e1f5ca8eb04358fc5daf  $FONT_CACHE/DreamHanSerifCN.zip" | sha256sum -c -
echo "3eb7783ea8f44fdb4a77737fd58eca80171e44890baf7be4e1cf832152366892  $FONT_CACHE/DreamHanSansCN.zip" | sha256sum -c -

unzip -jo "$FONT_CACHE/DreamHanSerifCN.zip" \
  '*DreamHanSerifCN-W7.ttf' \
  '*DreamHanSerifCN-W19.ttf' \
  -d "$FONT_DIR"
unzip -jo "$FONT_CACHE/DreamHanSansCN.zip" \
  '*DreamHanSansCN-W8.ttf' \
  '*DreamHanSansCN-W21.ttf' \
  -d "$FONT_DIR"
```

字体许可证：

```sh
curl -fsSL \
  https://raw.githubusercontent.com/Pal3love/dream-han-cjk/dream-3.03-sans-2.005-serif-2.003/LICENSE.txt \
  -o "$FONT_DIR/DreamHan-OFL.txt"
```

### 5.2 Maple Mono NF CN

固定版本：`v7.9`。

只安装以下四个字面：

```text
MapleMono-NF-CN-Regular.ttf
MapleMono-NF-CN-Bold.ttf
MapleMono-NF-CN-Italic.ttf
MapleMono-NF-CN-BoldItalic.ttf
```

```sh
FONT_CACHE="$HOME/.cache/pilcrow/fonts"
FONT_DIR="$HOME/.local/share/fonts/pilcrow"
MAPLE_URL="https://github.com/subframe7536/maple-font/releases/download/v7.9/MapleMono-NF-CN.zip"

mkdir -p "$FONT_CACHE" "$FONT_DIR"
curl -fL --retry 3 "$MAPLE_URL" -o "$FONT_CACHE/MapleMono-NF-CN.zip"
echo "af913b6322905348b3f50e4397fedc35b3a880db5effcce7969003051dcd3e94  $FONT_CACHE/MapleMono-NF-CN.zip" | sha256sum -c -

unzip -jo "$FONT_CACHE/MapleMono-NF-CN.zip" \
  '*MapleMono-NF-CN-Regular.ttf' \
  '*MapleMono-NF-CN-Bold.ttf' \
  '*MapleMono-NF-CN-Italic.ttf' \
  '*MapleMono-NF-CN-BoldItalic.ttf' \
  -d "$FONT_DIR"

curl -fsSL \
  https://raw.githubusercontent.com/subframe7536/maple-font/v7.9/OFL.txt \
  -o "$FONT_DIR/MapleMono-OFL.txt"
```

### 5.3 刷新字体缓存

```sh
fc-cache -f
```

## 6. 缓存与网络

- Dream 两个压缩包约 464 MB，Maple 压缩包约 159 MB。
- 不要在每个 CI 任务中重复下载。
- 缓存 key 必须包含字体版本和 SHA-256。
- 自托管 runner 应预置字体缓存，或使用内部镜像；从该环境直连 GitHub Release
  可能非常慢。
- GitHub 托管 runner 可以直接下载，但仍应持久化缓存。
- 字体文件不得提交到 Git，也不得把完整字体包放进普通构建产物。

## 7. 环境变量

```sh
export PATH="$HOME/.bun/bin:$HOME/.local/bin:$PATH"
export CHROME_PATH="/usr/bin/google-chrome"
```

只有可执行文件不在标准路径时才设置：

```sh
export SOFFICE_BIN="/path/to/soffice"
export TYPST_BIN="/path/to/typst"
export BUN_BIN="/path/to/bun"
```

## 8. 安装验收

以下命令必须能命中目标 family：

```sh
fc-match -f '%{family}\t%{style}\n' 'Liberation Serif:weight=regular'
fc-match -f '%{family}\t%{style}\n' 'Liberation Serif:weight=bold'
fc-match -f '%{family}\t%{style}\n' 'Liberation Sans:weight=regular'
fc-match -f '%{family}\t%{style}\n' 'Dream Han Serif CN:weight=regular'
fc-match -f '%{family}\t%{style}\n' 'Dream Han Sans CN:weight=regular'
fc-match -f '%{family}\t%{style}\n' 'Maple Mono NF CN:weight=regular'
typst fonts --variants | grep -E 'Liberation Serif|Liberation Sans|Dream Han Serif|Dream Han Sans|Maple Mono NF'
```

若输出落到 DejaVu、Noto 或其他系统默认字体，说明安装未完成，应停止而不是
继续构建。

## 9. 项目构建

字体和工具安装完成，且主题迁移完成后执行：

```sh
cd "$HOME/Projects/pilcrow"
bun install --frozen-lockfile
uv sync --frozen --python 3.14.7 --managed-python
bun run check
bun run specimen:all
bun run verify
```

成功标准：

- 所有字体检查通过。
- 四类普通样张和四类 Mermaid 样张全部生成。
- 普通样张为 3 页 A4。
- Mermaid 样张为 2 页 A4。
- `bun run verify` 无失败。

## 10. Agent 禁止事项

- 不安装专有字体或 `ttf-mscorefonts-installer`。
- 不使用字体 fallback 掩盖缺失字体。
- 不使用 `latest` 标签或未校验的字体文件。
- 不调用 `node`、`npm`、`pnpm` 或系统 Python。
- 不提交字体、`.venv`、`node_modules`、`outputs` 或样张产物。
- 不添加常驻服务、Nginx、systemd 或对外监听端口。
- 遇到版本、SHA-256 或字体名称不一致时停止并报告，不静默修复。
