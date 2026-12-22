#!/bin/bash
# 构建自包含 macOS release：下载官方 Node 运行时内置进 Sweep.app，打成 zip。
# 用法：./scripts/build-release.sh   （可选 VERSION=1.0.0 NODE_VERSION=v22.24.0）
set -euo pipefail
NODE_VERSION="${NODE_VERSION:-v22.24.0}"   # 需 >=22.15（聊天预览用 zstd）
VERSION="${VERSION:-1.0.0}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ARCH="$(uname -m)"
case "$ARCH" in
  arm64) NARCH=arm64 ;;
  x86_64) NARCH=x64 ;;
  *) echo "不支持的架构：$ARCH" >&2; exit 1 ;;
esac
BUILD="$(mktemp -d)"
trap 'rm -rf "$BUILD"' EXIT

echo "==> 下载官方 Node $NODE_VERSION darwin-$NARCH"
curl -fsSL -o "$BUILD/node.tar.gz" "https://nodejs.org/dist/$NODE_VERSION/node-$NODE_VERSION-darwin-$NARCH.tar.gz"
tar xzf "$BUILD/node.tar.gz" -C "$BUILD"
NODE_BIN="$BUILD/node-$NODE_VERSION-darwin-$NARCH/bin/node"

echo "==> 组装自包含 Sweep.app"
STAGE="$BUILD/Sweep.app"
cp -R "$ROOT/app/Sweep.app" "$STAGE"
mkdir -p "$STAGE/Contents/Resources/runtime"
cp "$NODE_BIN" "$STAGE/Contents/Resources/runtime/node"
chmod +x "$STAGE/Contents/Resources/runtime/node" "$STAGE/Contents/MacOS/run"
xattr -cr "$STAGE" 2>/dev/null || true

OUT="$ROOT/dist"; mkdir -p "$OUT"
ZIP="$OUT/Sweep-$VERSION-macOS-$NARCH.zip"
rm -f "$ZIP"
(cd "$BUILD" && zip -qry "$ZIP" Sweep.app)
echo "==> 完成：$ZIP ($(du -h "$ZIP" | cut -f1))"