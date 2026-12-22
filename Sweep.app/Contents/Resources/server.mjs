// 会话清理 · 独立本地工具（零依赖 Node）
// 用法：先退出 DSH，再 `node server.mjs`，浏览器打开 http://127.0.0.1:8765
// 直接读写 ~/.dsh 的会话文件与 workspace.json。DSH 运行时拒绝删除，杜绝内存写回。
import http from 'node:http'
import { readFile, writeFile, readdir, rm, stat, rename } from 'node:fs/promises'
import { zstdDecompressSync } from 'node:zlib'
import { join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __dirname = fileURLToPath(new URL('.', import.meta.url))
const DSH_HOME = resolve((process.env.DSH_HOME || join(homedir(), '.dsh')).replace(/^~(?=$|[/\\])/, homedir()))
const PORT = Number(process.env.PORT || 9765)
const ALLOW_RUNNING = process.env.SESSION_CLEANER_ALLOW_RUNNING === '1' // 仅测试用
const sessionsRoot = join(DSH_HOME, 'sessions')
const projDir = join(DSH_HOME, 'storages', 'session_projcache', 'sessions')
const wsFile = join(DSH_HOME, 'storages', 'workspace.json')
const SID_RE = /^(session-)?[A-Za-z0-9-]+$/

function dshRunning() {
  if (ALLOW_RUNNING) return false
  try {
    if (process.platform === 'win32') return /DSH/i.test(execFileSync('tasklist', [], { encoding: 'utf8' }))
    execFileSync('pgrep', ['-f', 'DSH NEXT.app/Contents/MacOS'], { stdio: 'ignore' })
    return true
  } catch { return false }
}

async function readWs() {
  try { return JSON.parse(await readFile(wsFile, 'utf8')) }
  catch { return { global: { workspaceIds: [], archivedSessionIds: [], pinnedSessionIds: [] }, tables: { workspaces: {} } } }
}
async function writeWs(ws) {
  const tmp = wsFile + '.tmp'
  await writeFile(tmp, JSON.stringify(ws, null, 2))
  await rename(tmp, wsFile)
}
async function readMeta(sid) {
  try {
    const d = JSON.parse(await readFile(join(projDir, sid + '.json'), 'utf8'))
    const r = d?.record?.rows || {}
    return { title: r?.title?.val || '', updatedAt: r?.sessionListMetadata?.val?.lastPromptAt || d?.record?.identity?.createdAt || 0, createdAt: d?.record?.identity?.createdAt || 0 }
  } catch { return { title: '', updatedAt: 0, createdAt: 0 } }
}
async function findSessionDir(sid) {
  let entries; try { entries = await readdir(sessionsRoot, { withFileTypes: true }) } catch { return null }
  for (const e of entries) {
    if (!e.isDirectory()) continue
    const c = join(sessionsRoot, e.name, sid)
    try { if ((await stat(c)).isDirectory()) return c } catch { /* keep scanning */ }
  }
  return null
}
const ZSTD_MAGIC = Buffer.from([0x28, 0xB5, 0x2F, 0xFD])
/** Read a session's chat transcript by decoding all concatenated zstd frames. */
async function readMessages(sid) {
  const dir = await findSessionDir(sid)
  if (!dir) return { messages: [], eventCount: 0 }
  let buf; try { buf = await readFile(join(dir, 'session.v4.jsonl.zstd')) } catch { return { messages: [], eventCount: 0 } }
  const offsets = []; let i = 0
  while ((i = buf.indexOf(ZSTD_MAGIC, i)) !== -1) { offsets.push(i); i += 4 }
  let text = ''
  for (let k = 0; k < offsets.length; k++) {
    const seg = buf.slice(offsets[k], k + 1 < offsets.length ? offsets[k + 1] : buf.length)
    try { text += zstdDecompressSync(seg).toString() } catch { /* skip bad frame */ }
  }
  const messages = []; let eventCount = 0
  for (const line of text.split('\n')) {
    if (!line) continue
    let o; try { o = JSON.parse(line) } catch { continue }
    eventCount++
    if (o.type === 'user/message') {
      let t = (o.data?.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n')
      t = t.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').trim()
      if (t) messages.push({ role: 'user', text: t.slice(0, 4000), time: o.time })
    } else if (o.type === 'assistant/message') {
      const t = (o.data?.message?.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n').trim()
      if (t) messages.push({ role: 'assistant', text: t.slice(0, 4000), time: o.time })
    }
  }
  return { messages, eventCount }
}
async function listDiskSessionIds() {
  const ids = new Set()
  let slugs; try { slugs = await readdir(sessionsRoot, { withFileTypes: true }) } catch { return ids }
  for (const s of slugs) {
    if (!s.isDirectory()) continue
    let entries; try { entries = await readdir(join(sessionsRoot, s.name), { withFileTypes: true }) } catch { continue }
    for (const e of entries) if (e.isDirectory() && SID_RE.test(e.name)) ids.add(e.name)
  }
  return ids
}
async function buildState() {
  const ws = await readWs()
  const archived = new Set(ws.global?.archivedSessionIds || [])
  const pinned = new Set(ws.global?.pinnedSessionIds || [])
  const workspaces = Object.entries(ws.tables?.workspaces || {}).map(([id, w]) => ({ id, title: w.title, path: w.path, sessionIds: [...(w.sessionIds || [])] }))
  const wsOf = {}; for (const w of workspaces) for (const s of w.sessionIds) wsOf[s] = w
  const idSet = await listDiskSessionIds(); for (const w of workspaces) for (const s of w.sessionIds) idSet.add(s)
  const sessions = []
  for (const sid of idSet) {
    const m = await readMeta(sid); const w = wsOf[sid]
    sessions.push({ id: sid, title: m.title || '', workspaceId: w?.id || null, workspaceTitle: w?.title || '(未分组)', archived: archived.has(sid), pinned: pinned.has(sid), updatedAt: m.updatedAt, createdAt: m.createdAt })
  }
  sessions.sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt))
  return { dshRunning: dshRunning(), dshHome: DSH_HOME, workspaces, sessions, archivedSessionIds: [...archived], pinnedSessionIds: [...pinned] }
}
async function removeIfExists(path, removed) {
  try { await stat(path) } catch { return }
  await rm(path, { recursive: true, force: true }); removed.push(path)
}
async function deleteSession(sid, purge) {
  if (!SID_RE.test(sid)) return { ok: false, error: '非法会话 id' }
  const ws = await readWs()
  if (purge === false) {
    const arr = ws.global.archivedSessionIds || (ws.global.archivedSessionIds = [])
    if (!arr.includes(sid)) arr.push(sid)
    ws.global.pinnedSessionIds = (ws.global.pinnedSessionIds || []).filter(x => x !== sid)
    await writeWs(ws); return { ok: true, mode: 'archive', sessionId: sid, removed: [] }
  }
  const removed = []
  const dir = await findSessionDir(sid); if (dir) await removeIfExists(dir, removed)
  await removeIfExists(join(projDir, sid + '.json'), removed)
  for (const w of Object.values(ws.tables?.workspaces || {})) w.sessionIds = (w.sessionIds || []).filter(x => x !== sid)
  ws.global.archivedSessionIds = (ws.global.archivedSessionIds || []).filter(x => x !== sid)
  ws.global.pinnedSessionIds = (ws.global.pinnedSessionIds || []).filter(x => x !== sid)
  await writeWs(ws); return { ok: true, mode: 'purge', sessionId: sid, removed }
}
async function deleteWorkspace(wid) {
  const ws = await readWs(); const w = ws.tables?.workspaces?.[wid]
  if (!w) return { ok: false, error: '未知工作区' }
  const sids = [...(w.sessionIds || [])]; const removed = []
  for (const sid of sids) {
    if (!SID_RE.test(sid)) continue
    const dir = await findSessionDir(sid); if (dir) await removeIfExists(dir, removed)
    await removeIfExists(join(projDir, sid + '.json'), removed)
  }
  delete ws.tables.workspaces[wid]
  ws.global.workspaceIds = (ws.global.workspaceIds || []).filter(x => x !== wid)
  const drop = new Set(sids)
  ws.global.archivedSessionIds = (ws.global.archivedSessionIds || []).filter(x => !drop.has(x))
  ws.global.pinnedSessionIds = (ws.global.pinnedSessionIds || []).filter(x => !drop.has(x))
  if (ws.global.defaultWorkspaceId === wid) delete ws.global.defaultWorkspaceId
  await writeWs(ws); return { ok: true, mode: 'workspace', workspaceId: wid, removedSessions: sids, removed }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost')
  const json = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)) }
  try {
    if (url.pathname === '/api/state') return json(200, await buildState())
    if (url.pathname === '/api/delete' && req.method === 'POST') {
      let body = ''; for await (const c of req) body += c
      let j; try { j = JSON.parse(body) } catch { return json(400, { ok: false, error: '请求体不是合法 JSON' }) }
      if (dshRunning()) return json(409, { ok: false, error: 'DSH 正在运行。请先完全退出 DSH，再回来删除。' })
      const id = String(j.id || '')
      let r
      if (j.kind === 'session') r = await deleteSession(id, j.purge !== false)
      else if (j.kind === 'workspace') r = await deleteWorkspace(id)
      else return json(400, { ok: false, error: '未知操作类型' })
      return json(200, r)
    }
    if (url.pathname === '/api/preview') {
      const sid = url.searchParams.get('id') || ''
      if (!SID_RE.test(sid)) return json(400, { ok: false, error: '非法会话 id' })
      const r = await readMessages(sid)
      return json(200, { ok: true, id: sid, ...r })
    }
    if (url.pathname === '/api/shutdown' && req.method === 'POST') {
      json(200, { ok: true })
      try { await rm('/tmp/dsh-sweep.pid', { force: true }) } catch {}
      setTimeout(() => process.exit(0), 150)
      return
    }
    if (url.pathname === '/' || url.pathname === '/index.html') {
      const html = await readFile(join(__dirname, 'index.html'))
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(html)
    }
    res.writeHead(404); res.end('not found')
  } catch (e) { json(500, { ok: false, error: String((e && e.message) || e) }) }
})
server.listen(PORT, '127.0.0.1', () => {
  console.log(`会话清理工具已启动 → http://127.0.0.1:${PORT}`)
  console.log(`DSH_HOME = ${DSH_HOME}`)
  console.log(dshRunning() ? '⚠️ 检测到 DSH 正在运行：删除已被禁用，请先退出 DSH。' : '✅ DSH 未运行，可以安全删除。')
})
