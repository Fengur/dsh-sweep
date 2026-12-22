#!/bin/bash
# 构建自包含 macOS release：下载官方 Node 运行时内置进 Sweep.app，打成 zip。
# 用法：./scripts/build-release.sh                 # 本机架构
#       TARGET_ARCH=x64 ./scripts/build-release.sh  # Intel
#       TARGET_ARCH=universal ./scripts/build-release.sh  # arm64+x64 通用
# 可选 VERSION=1.0.0 NODE_VERSION=v22.24.0（需 >=22.15，聊天预览用 zstd）
set -euo pipefail
NODE_VERSION="${NODE_VERSION:-v22.24.0}"
VERSION="${VERSION:-1.0.0}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
HOST="$(uname -m)"; [ "$HOST" = x86_64 ] && HOST=x64
TARGET="${TARGET_ARCH:-$HOST}"   # arm64 | x64 | universal
BUILD="$(mktemp -d)"; trap 'rm -rf "$BUILD"' EXIT

dl() {
  local a="$1"
  echo "==> 下载官方 Node $NODE_VERSION darwin-$a"
  curl -fsSL -o "$BUILD/node-$a.tar.gz" "https://nodejs.org/dist/$NODE_VERSION/node-$NODE_VERSION-darwin-$a.tar.gz"
  tar xzf "$BUILD/node-$a.tar.gz" -C "$BUILD"
}

case "$TARGET" in
  arm64|x64)
    dl "$TARGET"
    NODE_BIN="$BUILD/node-$NODE_VERSION-darwin-$TARGET/bin/node"
    ;;
  universal)
    dl arm64; dl x64
    echo "==> lipo 合并双架构 node"
    NODE_BIN="$BUILD/node-universal"
    lipo -create "$BUILD/node-$NODE_VERSION-darwin-arm64/bin/node" "$BUILD/node-$NODE_VERSION-darwin-x64/bin/node" -output "$NODE_BIN"
    ;;
  *) echo "不支持的 TARGET_ARCH：$TARGET（arm64|x64|universal）" >&2; exit 1 ;;
esac

echo "==> 组装自包含 Sweep.app ($TARGET)"
STAGE="$BUILD/Sweep.app"
cp -R "$ROOT/app/Sweep.app" "$STAGE"
mkdir -p "$STAGE/Contents/Resources/runtime"
cp "$NODE_BIN" "$STAGE/Contents/Resources/runtime/node"
chmod +x "$STAGE/Contents/Resources/runtime/node" "$STAGE/Contents/MacOS/run"
xattr -cr "$STAGE" 2>/dev/null || true

OUT="$ROOT/dist"; mkdir -p "$OUT"
ZIP="$OUT/Sweep-$VERSION-macOS-$TARGET.zip"
rm -f "$ZIP"
(cd "$BUILD" && zip -qry "$ZIP" Sweep.app)
echo "==> 完成：$ZIP ($(du -h "$ZIP" | cut -f1))"