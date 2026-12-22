#!/bin/bash
# Sweep · 双击启动（终端运行，关闭本窗口即停止）
TOOL="$(cd "$(dirname "$0")/Sweep.app/Contents/Resources" && pwd)"
NODE="$(command -v node || true)"
if [ -z "$NODE" ]; then
  for p in /opt/homebrew/bin/node /usr/local/bin/node /opt/local/bin/node "$HOME/.volta/bin/node"; do
    [ -x "$p" ] && { NODE="$p"; break; }
  done
fi
if [ -z "$NODE" ]; then
  echo "❌ 找不到 Node.js。请先安装：https://nodejs.org"
  read -r -p "按回车关闭窗口…"
  exit 1
fi
cd "$TOOL" || { echo "找不到工具目录：$TOOL"; read -r -p "按回车关闭窗口…"; exit 1; }
echo "🧹 Sweep · for DeepSeek Harness  →  http://127.0.0.1:9765"
echo "   DSH 运行时删除被禁用，请先完全退出 DSH，再点页面「刷新」。"
echo "   停止：关闭本窗口或按 Ctrl+C（也可点页面「停止服务」）。"
echo ""
( for i in $(seq 1 40); do /usr/bin/curl -s -m 1 "http://127.0.0.1:9765/api/state" >/dev/null 2>&1 && break; sleep 0.2; done; osascript "$TOOL/open-or-focus.applescript" "http://127.0.0.1:9765" ) &
PORT=9765 exec "$NODE" server.mjs