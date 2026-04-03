import { spawn } from 'node:child_process'
import { AuthService, InMemoryAuthRepository, PermissionDeniedError } from '../auth/service'
import { ProcessSupervisor, type ProcessSupervisorEvent } from '../daemon/processSupervisor'

export interface CreateAgentOpsServerOptions {
  host?: string
  port?: number
  jwtSecret: string
  bootstrapAdmin: {
    username: string
    password: string
    displayName: string
  }
}

export interface AgentOpsServer {
  baseUrl: string
  stop: () => Promise<void>
}

const PROCESS_ACTION_PERMISSION: Record<string, string> = {
  start: 'process.control.start',
  stop: 'process.control.stop',
  restart: 'process.control.restart',
  interrupt: 'process.control.interrupt',
}

export async function createAgentOpsServer(
  options: CreateAgentOpsServerOptions,
): Promise<AgentOpsServer> {
  const host = options.host ?? '127.0.0.1'
  const port = options.port ?? 0

  const repo = new InMemoryAuthRepository()
  const auth = new AuthService({
    repo,
    jwtSecret: options.jwtSecret,
    accessTokenTtlSec: 15 * 60,
    refreshTokenTtlSec: 24 * 60 * 60,
  })
  await auth.bootstrapAdmin(options.bootstrapAdmin)

  const supervisor = new ProcessSupervisor({
    spawnProcess: (_processId, command) => {
      const [bin, ...args] = command
      if (!bin) {
        throw new Error('Cannot start process without command')
      }
      return spawn(bin, args, {
        stdio: ['ignore', 'pipe', 'pipe'],
      }) as never
    },
    backoffMs: [500, 1_000, 2_000, 5_000],
    logBufferSize: 2_000,
  })

  const server = Bun.serve({
    hostname: host,
    port,
    fetch: async request => {
      const url = new URL(request.url)
      const pathname = url.pathname

      if (pathname === '/' && request.method === 'GET') {
        return new Response(BASIC_WEB_UI, {
          headers: { 'content-type': 'text/html; charset=utf-8' },
        })
      }

      if (!pathname.startsWith('/api/')) {
        return json({ error: 'not_found' }, 404)
      }

      if (pathname === '/api/auth/login' && request.method === 'POST') {
        const body = await readJsonBody(request)
        const username = readString(body.username)
        const password = readString(body.password)

        if (!username || !password) {
          return json({ error: 'username_and_password_required' }, 400)
        }

        const tokens = await auth.login({
          username,
          password,
          ip: getRequestIp(request),
          userAgent: request.headers.get('user-agent') ?? 'unknown',
        })
        if (!tokens) {
          return json({ error: 'invalid_credentials' }, 401)
        }

        return json(tokens, 200)
      }

      if (pathname === '/api/auth/refresh' && request.method === 'POST') {
        const body = await readJsonBody(request)
        const refreshToken = readString(body.refreshToken)
        if (!refreshToken) {
          return json({ error: 'refresh_token_required' }, 400)
        }

        const tokens = await auth.refresh({
          refreshToken,
          ip: getRequestIp(request),
          userAgent: request.headers.get('user-agent') ?? 'unknown',
        })
        if (!tokens) {
          return json({ error: 'invalid_refresh_token' }, 401)
        }

        return json(tokens, 200)
      }

      if (pathname === '/api/auth/logout' && request.method === 'POST') {
        const body = await readJsonBody(request)
        const refreshToken = readString(body.refreshToken)
        if (!refreshToken) {
          return json({ error: 'refresh_token_required' }, 400)
        }

        await auth.logout({
          refreshToken,
          ip: getRequestIp(request),
          userAgent: request.headers.get('user-agent') ?? 'unknown',
        })
        return json({ ok: true }, 200)
      }

      if (pathname === '/api/auth/me' && request.method === 'GET') {
        const currentUser = await requireAuth(request, auth)
        if (currentUser instanceof Response) {
          return currentUser
        }
        return json({
          id: currentUser.id,
          username: currentUser.username,
          displayName: currentUser.displayName,
          permissions: currentUser.permissions,
        })
      }

      if (pathname === '/api/processes' && request.method === 'GET') {
        const permission = await requirePermission(request, auth, 'process.read')
        if (permission instanceof Response) {
          return permission
        }

        return json({
          processes: supervisor.listProcesses(),
        })
      }

      const processDetailMatch = pathname.match(/^\/api\/processes\/([^/]+)$/)
      if (processDetailMatch && request.method === 'GET') {
        const permission = await requirePermission(request, auth, 'process.read')
        if (permission instanceof Response) {
          return permission
        }

        const processId = decodeURIComponent(processDetailMatch[1] ?? '')
        const process = supervisor.getProcess(processId)
        if (!process) {
          return json({ error: 'process_not_found' }, 404)
        }
        return json({
          process,
          logs: supervisor.getProcessLogs(processId),
        })
      }

      const processEventsMatch = pathname.match(
        /^\/api\/processes\/([^/]+)\/events$/,
      )
      if (processEventsMatch && request.method === 'GET') {
        const permission = await requirePermission(request, auth, 'process.read')
        if (permission instanceof Response) {
          return permission
        }
        const processId = decodeURIComponent(processEventsMatch[1] ?? '')
        return createSseResponse(supervisor, processId)
      }

      const processActionMatch = pathname.match(
        /^\/api\/processes\/([^/]+)\/actions$/,
      )
      if (processActionMatch && request.method === 'POST') {
        const processId = decodeURIComponent(processActionMatch[1] ?? '')
        const body = await readJsonBody(request)
        const action = readString(body.action)

        if (!action || !(action in PROCESS_ACTION_PERMISSION)) {
          return json({ error: 'invalid_action' }, 400)
        }

        const permission = await requirePermission(
          request,
          auth,
          PROCESS_ACTION_PERMISSION[action] ?? '',
        )
        if (permission instanceof Response) {
          return permission
        }

        if (action === 'start') {
          const cmd = readStringArray(body.command)
          if (cmd.length === 0) {
            return json({ error: 'command_required_for_start' }, 400)
          }

          supervisor.startProcess(processId, cmd)
          await auth.logAuditEvent({
            action: 'process.control.start',
            userId: permission.id,
            ip: getRequestIp(request),
            userAgent: request.headers.get('user-agent') ?? 'unknown',
            metadata: { processId, command: cmd },
          })
          return json({ ok: true }, 202)
        }

        if (action === 'stop') {
          supervisor.stopProcess(processId)
          await auth.logAuditEvent({
            action: 'process.control.stop',
            userId: permission.id,
            ip: getRequestIp(request),
            userAgent: request.headers.get('user-agent') ?? 'unknown',
            metadata: { processId },
          })
          return json({ ok: true }, 202)
        }

        if (action === 'restart') {
          supervisor.restartProcess(processId)
          await auth.logAuditEvent({
            action: 'process.control.restart',
            userId: permission.id,
            ip: getRequestIp(request),
            userAgent: request.headers.get('user-agent') ?? 'unknown',
            metadata: { processId },
          })
          return json({ ok: true }, 202)
        }

        if (action === 'interrupt') {
          supervisor.interruptProcess(processId)
          await auth.logAuditEvent({
            action: 'process.control.interrupt',
            userId: permission.id,
            ip: getRequestIp(request),
            userAgent: request.headers.get('user-agent') ?? 'unknown',
            metadata: { processId },
          })
          return json({ ok: true }, 202)
        }

        return json({ error: 'invalid_action' }, 400)
      }

      return json({ error: 'not_found' }, 404)
    },
  })

  return {
    baseUrl: `http://${host}:${server.port}`,
    stop: async () => {
      await supervisor.shutdown()
      server.stop(true)
    },
  }
}

function json(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
    },
  })
}

async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  try {
    return (await request.json()) as Record<string, unknown>
  } catch {
    return {}
  }
}

function readString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null
  }
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function readStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return []
  }
  return value.filter(item => typeof item === 'string' && item.trim().length > 0)
}

function getRequestIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) {
    return forwarded.split(',')[0]?.trim() || 'unknown'
  }
  return 'unknown'
}

async function requireAuth(
  request: Request,
  auth: AuthService,
): Promise<{ id: string; username: string; displayName: string; permissions: string[] } | Response> {
  const authHeader = request.headers.get('authorization')
  if (!authHeader?.startsWith('Bearer ')) {
    return json({ error: 'unauthorized' }, 401)
  }

  const token = authHeader.slice('Bearer '.length).trim()
  if (!token) {
    return json({ error: 'unauthorized' }, 401)
  }

  const user = await auth.authenticateAccessToken(token)
  if (!user) {
    return json({ error: 'unauthorized' }, 401)
  }
  return user
}

async function requirePermission(
  request: Request,
  auth: AuthService,
  permission: string,
): Promise<{ id: string; username: string; displayName: string; permissions: string[] } | Response> {
  const user = await requireAuth(request, auth)
  if (user instanceof Response) {
    return user
  }
  try {
    await auth.assertPermission(user.id, permission)
  } catch (error) {
    if (error instanceof PermissionDeniedError) {
      return json({ error: 'forbidden' }, 403)
    }
    return json({ error: 'internal_error' }, 500)
  }
  return user
}

function createSseResponse(
  supervisor: ProcessSupervisor,
  processId: string,
): Response {
  const encoder = new TextEncoder()
  let detach: (() => void) | null = null

  const stream = new ReadableStream({
    start(controller) {
      const writeEvent = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
        )
      }

      const listener = (payload: ProcessSupervisorEvent) => {
        if (payload.processId !== processId) {
          return
        }
        writeEvent('process-event', payload)
      }

      supervisor.on('process-event', listener)
      writeEvent('connected', {
        processId,
        timestamp: Date.now(),
      })

      const snapshot = supervisor.getProcess(processId)
      if (snapshot) {
        writeEvent('snapshot', snapshot)
      }

      const heartbeat = setInterval(() => {
        controller.enqueue(encoder.encode(': keepalive\n\n'))
      }, 15_000)

      detach = () => {
        clearInterval(heartbeat)
        supervisor.off('process-event', listener)
      }
    },
    cancel() {
      detach?.()
      detach = null
    },
  })

  return new Response(stream, {
    status: 200,
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
    },
  })
}

const BASIC_WEB_UI = String.raw`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Agent Ops</title>
    <style>
      :root {
        --bg: #f3efe6;
        --panel: #fffdf8;
        --ink: #102018;
        --muted: #4e5d55;
        --accent: #0c7f4f;
        --danger: #a3382b;
        --border: #d7d0c3;
      }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        font-family: "IBM Plex Sans", "Noto Sans", sans-serif;
        color: var(--ink);
        background:
          radial-gradient(1200px 420px at 95% -10%, #d2f0df 0, transparent 60%),
          radial-gradient(1200px 420px at -10% 110%, #f8dcc8 0, transparent 60%),
          var(--bg);
      }
      main { max-width: 1080px; margin: 24px auto; padding: 0 16px; }
      .panel {
        background: var(--panel);
        border: 1px solid var(--border);
        border-radius: 14px;
        padding: 16px;
        box-shadow: 0 12px 28px rgba(16, 32, 24, 0.08);
      }
      h1, h2, h3 { margin: 0 0 12px; font-family: "Space Grotesk", sans-serif; }
      .row { display: flex; gap: 8px; flex-wrap: wrap; }
      input, button, select {
        border-radius: 10px;
        border: 1px solid var(--border);
        padding: 10px 12px;
        font: inherit;
      }
      button {
        background: var(--accent);
        color: #fff;
        border: 0;
        cursor: pointer;
      }
      button.secondary { background: #516158; }
      button.danger { background: var(--danger); }
      #layout {
        display: grid;
        grid-template-columns: 1fr;
        gap: 14px;
      }
      @media (min-width: 900px) {
        #layout { grid-template-columns: 1.2fr 1fr; }
      }
      table {
        width: 100%;
        border-collapse: collapse;
      }
      th, td {
        text-align: left;
        border-bottom: 1px solid var(--border);
        padding: 10px 6px;
        font-size: 14px;
      }
      #logbox {
        background: #121515;
        color: #ddf7e8;
        border-radius: 12px;
        min-height: 220px;
        max-height: 320px;
        overflow: auto;
        padding: 12px;
        font-family: "IBM Plex Mono", monospace;
        font-size: 12px;
      }
      .muted { color: var(--muted); }
      .hidden { display: none; }
      .chip {
        display: inline-block;
        border-radius: 999px;
        padding: 4px 10px;
        background: #e8f4ed;
        color: #0b7248;
        font-size: 12px;
      }
    </style>
  </head>
  <body>
    <main>
      <h1>Agent Ops Monitor</h1>
      <div class="panel" id="loginPanel">
        <h2>Sign In</h2>
        <div class="row">
          <input id="username" placeholder="username" />
          <input id="password" type="password" placeholder="password" />
          <button id="loginBtn">Login</button>
        </div>
        <p id="loginMsg" class="muted"></p>
      </div>

      <div id="appPanel" class="hidden">
        <div class="row" style="justify-content:space-between; margin-bottom:8px;">
          <span class="chip" id="whoami"></span>
          <button id="refreshBtn" class="secondary">Refresh</button>
        </div>
        <div id="layout">
          <section class="panel">
            <h3>Processes</h3>
            <table>
              <thead>
                <tr><th>ID</th><th>Status</th><th>Restarts</th></tr>
              </thead>
              <tbody id="processRows"></tbody>
            </table>
          </section>
          <section class="panel">
            <h3>Process Detail</h3>
            <div class="row">
              <input id="processIdInput" placeholder="process id" />
              <button data-action="start">Start</button>
              <button data-action="interrupt" class="secondary">Interrupt</button>
              <button data-action="restart" class="secondary">Restart</button>
              <button data-action="stop" class="danger">Stop</button>
            </div>
            <p id="detailMsg" class="muted"></p>
            <pre id="logbox"></pre>
          </section>
        </div>
      </div>
    </main>
    <script>
      const state = {
        accessToken: null,
        selectedProcess: "demo",
        streamReader: null
      }

      const loginBtn = document.getElementById("loginBtn")
      const refreshBtn = document.getElementById("refreshBtn")
      const processRows = document.getElementById("processRows")
      const loginMsg = document.getElementById("loginMsg")
      const detailMsg = document.getElementById("detailMsg")
      const logbox = document.getElementById("logbox")
      const whoami = document.getElementById("whoami")
      const processIdInput = document.getElementById("processIdInput")

      function authHeaders() {
        return state.accessToken ? { authorization: "Bearer " + state.accessToken } : {}
      }

      async function login() {
        loginMsg.textContent = ""
        const username = document.getElementById("username").value.trim()
        const password = document.getElementById("password").value
        const resp = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ username, password })
        })
        if (!resp.ok) {
          loginMsg.textContent = "Login failed"
          return
        }
        const body = await resp.json()
        state.accessToken = body.accessToken
        document.getElementById("loginPanel").classList.add("hidden")
        document.getElementById("appPanel").classList.remove("hidden")
        await refreshProfile()
        await loadProcesses()
        connectStream(state.selectedProcess)
      }

      async function refreshProfile() {
        const resp = await fetch("/api/auth/me", { headers: authHeaders() })
        if (!resp.ok) {
          whoami.textContent = "session expired"
          return
        }
        const me = await resp.json()
        whoami.textContent = me.displayName + " (" + me.username + ")"
      }

      async function loadProcesses() {
        const resp = await fetch("/api/processes", { headers: authHeaders() })
        if (!resp.ok) {
          detailMsg.textContent = "Unable to fetch processes"
          return
        }
        const body = await resp.json()
        const rows = body.processes.map(p => (
          "<tr data-id=\"" + p.id + "\"><td>" + p.id + "</td><td>" + p.status + "</td><td>" + p.restartCount + "</td></tr>"
        )).join("")
        processRows.innerHTML = rows || "<tr><td colspan=\"3\" class=\"muted\">No running process yet</td></tr>"
      }

      async function control(action) {
        const processId = (processIdInput.value || state.selectedProcess).trim()
        state.selectedProcess = processId
        const command = action === "start" ? ["bun", "--version"] : undefined
        const resp = await fetch("/api/processes/" + encodeURIComponent(processId) + "/actions", {
          method: "POST",
          headers: { ...authHeaders(), "content-type": "application/json" },
          body: JSON.stringify({ action, command })
        })
        detailMsg.textContent = resp.ok ? ("Action accepted: " + action) : "Action denied"
        await loadProcesses()
        connectStream(processId)
      }

      async function connectStream(processId) {
        if (!state.accessToken) return
        if (state.streamReader) {
          try { state.streamReader.cancel() } catch {}
          state.streamReader = null
        }
        logbox.textContent = ""
        const resp = await fetch("/api/processes/" + encodeURIComponent(processId) + "/events", {
          headers: authHeaders()
        })
        if (!resp.ok || !resp.body) {
          detailMsg.textContent = "Unable to open event stream"
          return
        }
        const reader = resp.body.getReader()
        state.streamReader = reader
        const decoder = new TextDecoder()
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          logbox.textContent += decoder.decode(value)
          logbox.scrollTop = logbox.scrollHeight
        }
      }

      loginBtn.addEventListener("click", () => { void login() })
      refreshBtn.addEventListener("click", () => { void loadProcesses() })
      processRows.addEventListener("click", event => {
        const row = event.target.closest("tr[data-id]")
        if (!row) return
        state.selectedProcess = row.dataset.id
        processIdInput.value = state.selectedProcess
        connectStream(state.selectedProcess)
      })
      document.querySelectorAll("button[data-action]").forEach(button => {
        button.addEventListener("click", () => {
          const action = button.dataset.action
          void control(action)
        })
      })
    </script>
  </body>
</html>`
