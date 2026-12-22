<div align="center">

<img src="assets/icon-1024.png" width="128" alt="Sweep icon">

# Sweep

**Clean up DeepSeek Harness sessions & workspaces.**

DSH 原生只能归档会话；Sweep 补上真正的删除——单个会话、整个工作区（级联）。

[English](#english) · [中文](#中文) · [License](#license)

</div>

---

## English

DSH (DeepSeek Harness) only lets you *archive* sessions from the sidebar. **Sweep** is a tiny, zero-dependency local tool that actually **deletes** sessions and whole workspaces, cleaning the three places DSH keeps them.

![Sweep UI](assets/ui-preview.png)

Click any session to preview its chat before deleting:

![Sweep chat preview](assets/ui-preview-chat.png)

### Why a standalone tool?

A permanent delete must happen while DSH is **not running** — otherwise DSH's in-memory registry writes the session back. So Sweep runs as a local web app you use **after quitting DSH**. It detects a running DSH and **disables deletion**, making the "quit first" rule a mechanism, not a checkbox.

### Features

- 🗑 **Delete a session** (permanent) or **archive** it (keep files).
- 📁 **Delete a workspace** — cascades to every session under it.
- 🧹 Cleans all **3 places**: session log dir, projection cache, `workspace.json` index.
- 🛡 **Running-guard**: deletion disabled while DSH is running.
- 🔍 Search, multi-select bulk delete, workspace tree.
- ⏻ **Stop button** right in the page.
- 🪶 **Zero dependencies** — one Node file + one HTML file. Localhost only.

### Install & use

**Grab the self-contained app from [Releases](https://github.com/Fengur/dsh-sweep/releases)** — pick **arm64** (Apple Silicon), **x64** (Intel), or **universal** (both). Unzip, drag `Sweep.app` into **Applications**. **No Node.js required** — the runtime is bundled inside the app.

| Requirement | Detail |
|---|---|
| OS | macOS — `arm64` (Apple Silicon) / `x64` (Intel) / `universal` (both) |
| Node.js | **Not needed** for the release app (bundled). Only if running from source. |
| Gatekeeper | App is unsigned → first launch: **right-click → Open** |
| Network | Localhost only (`127.0.0.1`), nothing leaves your machine |

1. **Quit DSH** completely (⌘Q).
2. Open **Sweep.app**.
3. Browser opens **http://127.0.0.1:9765** → click **Refresh** → delete.
4. Click **⏻ Stop** in the page, then reopen DSH.

**Run from source** (instead of the release app): requires **Node.js 22.15+** (the chat preview uses zstd). Then `node src/server.mjs`.

### How it works

A permanent delete removes:

| # | Place | Path |
|---|-------|------|
| 1 | Session log | `~/.dsh/sessions/<workspace>/session-<id>/` |
| 2 | Projection cache | `~/.dsh/storages/session_projcache/sessions/session-<id>.json` |
| 3 | Index | `~/.dsh/storages/workspace.json` (`sessionIds` / `archived` / `pinned`) |

DSH re-aggregates sessions from disk on startup, so removing only the index would let a session return — Sweep removes all three. Workspace deletion also drops the workspace record and cascades to its sessions.

### Safety

- **Unrecoverable**: permanent delete removes files. Use *archive* to keep files.
- **Running-guard**: server refuses deletion while a DSH process is detected.
- **Path-traversal guard**: invalid ids rejected.
- **Localhost only**: server binds `127.0.0.1`, never exposed.

### Configuration

| Env | Default | Meaning |
|-----|---------|---------|
| `PORT` | `9765` | Local port |
| `DSH_HOME` | `~/.dsh` | DSH data dir |

### Development

```bash
node src/server.mjs        # serve http://127.0.0.1:9765
```

`server.mjs` (Node HTTP + fs) serves `index.html` (vanilla JS). The macOS app is a thin shell-script bundle (`app/Sweep.app/Contents/MacOS/run`) that toggles the server and opens the browser.

---

## 中文

DSH（DeepSeek Harness）侧边栏只能**归档**会话。**Sweep** 是一个零依赖的本地小工具，真正**删除**会话与整个工作区，清掉 DSH 存放它们的三处位置。

### 为什么是独立工具？

彻底删除必须在 **DSH 未运行**时进行——否则 DSH 内存里的注册表会把会话写回。所以 Sweep 是个本地网页应用，**退出 DSH 后**使用。它检测到 DSH 在运行就**禁用删除**，把"先退出"变成机制而非勾选框。

### 功能

- 🗑 删除单个会话（彻底）或归档（保留文件）。
- 📁 删除工作区——级联删除其下所有会话。
- 🧹 清理三处：会话日志目录、投影缓存、`workspace.json` 索引。
- 🛡 运行守卫：DSH 运行时禁用删除。
- 🔍 搜索、勾选批量删除、工作区树。
- ⏻ 页面内置「停止服务」按钮。
- 🪶 零依赖，仅监听 127.0.0.1。

### 安装与使用

**从 [Releases](https://github.com/Fengur/dsh-sweep/releases) 下载自包含应用**（按机型选 **arm64**/Apple Silicon、**x64**/Intel、或 **universal**/通用），解压后把 `Sweep.app` 拖进**应用程序**。**无需安装 Node.js**——运行时已内置在 app 里。

| 依赖 | 说明 |
|---|---|
| 系统 | macOS — `arm64`(Apple Silicon) / `x64`(Intel) / `universal`(通用) |
| Node.js | release 应用**不需要**（已内置）；仅从源码运行时需要 |
| Gatekeeper | 应用未签名 → 首次**右键 → 打开** |
| 网络 | 仅监听本机 `127.0.0.1`，数据不出本机 |

1. **完全退出 DSH**（⌘Q）。
2. 打开 **Sweep.app**。
3. 浏览器打开 **http://127.0.0.1:9765** → 点「刷新」→ 删除。
4. 点页面「⏻ 停止服务」，重新打开 DSH。

**从源码运行**（不用 release 应用）：需 **Node.js 22.15+**（聊天预览用到 zstd），然后 `node src/server.mjs`。

### 安全

- **不可恢复**：彻底删除会删文件；想保留请用「归档」。
- **运行守卫**：检测到 DSH 进程即拒绝删除。
- **路径穿越防护**：非法 id 拒绝。
- **仅本地**：只绑定 127.0.0.1。

---

## License

MIT — see [LICENSE](LICENSE).