# CI 环境准备

以下命令以 Debian/Ubuntu 为例。其他发行版只需替换系统包命令和浏览器、
LibreOffice 的启动方式。

## 系统工具

```sh
sudo apt-get update
sudo apt-get install -y --no-install-recommends \
  ca-certificates curl git unzip fontconfig poppler-utils \
  chromium libreoffice-writer
```

不使用 apt 字体包。`--no-install-recommends` 避免系统包顺带安装 Liberation。
Chrome/Chromium 和 LibreOffice 如果不在 `PATH`，通过环境变量指定：

```sh
export CHROME_PATH=/path/to/chrome
export SOFFICE_BIN=/path/to/soffice
```

## Bun 和 Typst

```sh
curl https://mise.run | sh
export PATH="$HOME/.local/bin:$PATH"
eval "$(mise activate bash)"
mise use -g bun@latest typst@latest
```

## 字体

默认字体全部从 GitHub 安装。字体仓库和用途见
[README 的字体表](../README.md#安装)。

```sh
FONT_DIR="$HOME/.local/share/fonts"
DOWNLOAD_DIR="$HOME/.cache/pilcrow-fonts"
mkdir -p "$FONT_DIR" "$DOWNLOAD_DIR"

curl -fL \
  https://github.com/liberationfonts/liberation-fonts/files/7261482/liberation-fonts-ttf-2.1.5.tar.gz \
  -o "$DOWNLOAD_DIR/liberation.tar.gz"
tar -xzf "$DOWNLOAD_DIR/liberation.tar.gz" -C "$FONT_DIR" \
  --strip-components=1 --wildcards '*.ttf'

curl -fL \
  https://github.com/Pal3love/dream-han-cjk/releases/latest/download/DreamHanSerifCN.zip \
  -o "$DOWNLOAD_DIR/dream-serif.zip"
curl -fL \
  https://github.com/Pal3love/dream-han-cjk/releases/latest/download/DreamHanSansCN.zip \
  -o "$DOWNLOAD_DIR/dream-sans.zip"
unzip -jo "$DOWNLOAD_DIR/dream-serif.zip" -d "$FONT_DIR"
unzip -jo "$DOWNLOAD_DIR/dream-sans.zip" -d "$FONT_DIR"

curl -fL \
  https://github.com/subframe7536/maple-font/releases/latest/download/MapleMono-NF-CN.zip \
  -o "$DOWNLOAD_DIR/maple.zip"
unzip -jo "$DOWNLOAD_DIR/maple.zip" -d "$FONT_DIR"

fc-cache -f
```

使用自定义字体时，替换这一段为相应的字体安装步骤，并同步修改
`core/fonts.ts` 和主题 JSON。

## 验证

```sh
bun install --frozen-lockfile
bun run verify
```
