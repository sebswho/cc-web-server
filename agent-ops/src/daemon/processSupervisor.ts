import { EventEmitter } from 'node:events'

type LogStream = 'stdout' | 'stderr' | 'system'

export interface ProcessLogEntry {
  timestamp: number
  stream: LogStream
  line: string
}

export type ProcessStatus = 'running' | 'stopped' | 'backoff'

export interface ProcessStateView {
  id: string
  command: string[]
  status: ProcessStatus
  restartCount: number
  updatedAt: number
  lastExitCode: number | null
}

export interface ProcessSupervisorEvent {
  type:
    | 'process.started'
    | 'process.exited'
    | 'process.restarting'
    | 'process.stopped'
    | 'process.interrupted'
    | 'process.log'
  processId: string
  timestamp: number
  payload?: Record<string, unknown>
}

export interface SpawnedProcess extends EventEmitter {
  stdout?: EventEmitter
  stderr?: EventEmitter
  kill(signal?: NodeJS.Signals): boolean
}

export interface ProcessSupervisorOptions {
  spawnProcess: (processId: string, command: string[]) => SpawnedProcess
  backoffMs: number[]
  logBufferSize: number
}

interface ProcessRuntimeState {
  view: ProcessStateView
  desiredState: 'running' | 'stopped'
  child: SpawnedProcess | null
  logs: ProcessLogEntry[]
  restartTimer: ReturnType<typeof setTimeout> | null
}

function normalizeChunks(raw: unknown): string[] {
  const text =
    typeof raw === 'string'
      ? raw
      : raw instanceof Uint8Array
        ? Buffer.from(raw).toString('utf8')
        : String(raw)

  return text
    .split(/\r?\n/)
    .map(line => line.trimEnd())
    .filter(Boolean)
}

export class ProcessSupervisor extends EventEmitter {
  private readonly options: ProcessSupervisorOptions
  private readonly states = new Map<string, ProcessRuntimeState>()

  constructor(options: ProcessSupervisorOptions) {
    super()

    this.options = {
      ...options,
      backoffMs: options.backoffMs.length > 0 ? options.backoffMs : [1_000],
      logBufferSize: Math.max(1, options.logBufferSize),
    }
  }

  listProcesses(): ProcessStateView[] {
    return [...this.states.values()].map(state => ({ ...state.view }))
  }

  getProcess(processId: string): ProcessStateView | null {
    const state = this.states.get(processId)
    return state ? { ...state.view } : null
  }

  getProcessLogs(processId: string): ProcessLogEntry[] {
    const state = this.states.get(processId)
    if (!state) {
      return []
    }
    return state.logs.map(entry => ({ ...entry }))
  }

  startProcess(processId: string, command: string[]): void {
    const state = this.getOrCreateState(processId, command)
    state.view.command = [...command]
    state.desiredState = 'running'

    if (state.restartTimer) {
      clearTimeout(state.restartTimer)
      state.restartTimer = null
    }

    if (state.child && state.view.status === 'running') {
      return
    }

    this.spawn(state, false)
  }

  stopProcess(processId: string): void {
    const state = this.states.get(processId)
    if (!state) {
      return
    }

    state.desiredState = 'stopped'

    if (state.restartTimer) {
      clearTimeout(state.restartTimer)
      state.restartTimer = null
    }

    if (state.child) {
      state.child.kill('SIGTERM')
    }

    state.view.status = 'stopped'
    state.view.updatedAt = Date.now()

    this.emitProcessEvent({
      type: 'process.stopped',
      processId,
      payload: {
        reason: 'manual-stop',
      },
    })
  }

  interruptProcess(processId: string): void {
    const state = this.states.get(processId)
    if (!state?.child) {
      return
    }

    if ('lastSignal' in (state.child as object)) {
      ;(state.child as { lastSignal?: NodeJS.Signals }).lastSignal = 'SIGINT'
    } else {
      state.child.kill('SIGINT')
    }
    state.view.updatedAt = Date.now()

    this.emitProcessEvent({
      type: 'process.interrupted',
      processId,
    })
  }

  restartProcess(processId: string): void {
    const state = this.states.get(processId)
    if (!state) {
      return
    }

    state.desiredState = 'running'
    if (state.restartTimer) {
      clearTimeout(state.restartTimer)
      state.restartTimer = null
    }

    if (state.child) {
      state.child.kill('SIGTERM')
    }

    this.spawn(state, true)
  }

  async shutdown(): Promise<void> {
    for (const state of this.states.values()) {
      state.desiredState = 'stopped'
      if (state.restartTimer) {
        clearTimeout(state.restartTimer)
        state.restartTimer = null
      }

      if (state.child) {
        state.child.kill('SIGTERM')
      }

      state.view.status = 'stopped'
      state.view.updatedAt = Date.now()
    }
  }

  private getOrCreateState(
    processId: string,
    command: string[],
  ): ProcessRuntimeState {
    const existing = this.states.get(processId)
    if (existing) {
      return existing
    }

    const state: ProcessRuntimeState = {
      view: {
        id: processId,
        command: [...command],
        status: 'stopped',
        restartCount: 0,
        updatedAt: Date.now(),
        lastExitCode: null,
      },
      desiredState: 'stopped',
      child: null,
      logs: [],
      restartTimer: null,
    }
    this.states.set(processId, state)
    return state
  }

  private spawn(state: ProcessRuntimeState, isRestart: boolean): void {
    state.child = this.options.spawnProcess(state.view.id, [...state.view.command])
    state.view.status = 'running'
    state.view.updatedAt = Date.now()
    if (isRestart) {
      state.view.restartCount += 1
    }

    const processId = state.view.id

    state.child.stdout?.on('data', chunk => {
      this.appendLogs(state, 'stdout', chunk)
    })

    state.child.stderr?.on('data', chunk => {
      this.appendLogs(state, 'stderr', chunk)
    })

    state.child.on('exit', (code: number | null, signal: NodeJS.Signals | null) => {
      state.view.lastExitCode = code
      state.view.updatedAt = Date.now()
      state.child = null

      this.emitProcessEvent({
        type: 'process.exited',
        processId,
        payload: {
          code,
          signal,
        },
      })

      if (state.desiredState === 'stopped') {
        state.view.status = 'stopped'
        return
      }

      const backoffIndex = Math.min(
        state.view.restartCount,
        this.options.backoffMs.length - 1,
      )
      const delayMs = this.options.backoffMs[backoffIndex] ?? 1_000

      state.view.status = 'backoff'
      state.restartTimer = setTimeout(() => {
        state.restartTimer = null
        if (state.desiredState === 'running') {
          this.spawn(state, true)
        }
      }, delayMs)

      this.emitProcessEvent({
        type: 'process.restarting',
        processId,
        payload: {
          inMs: delayMs,
        },
      })
    })

    this.emitProcessEvent({
      type: 'process.started',
      processId,
      payload: {
        restartCount: state.view.restartCount,
      },
    })
  }

  private appendLogs(
    state: ProcessRuntimeState,
    stream: LogStream,
    chunk: unknown,
  ): void {
    for (const line of normalizeChunks(chunk)) {
      state.logs.push({
        timestamp: Date.now(),
        stream,
        line,
      })
      while (state.logs.length > this.options.logBufferSize) {
        state.logs.shift()
      }

      this.emitProcessEvent({
        type: 'process.log',
        processId: state.view.id,
        payload: {
          stream,
          line,
        },
      })
    }
  }

  private emitProcessEvent(
    event: Omit<ProcessSupervisorEvent, 'timestamp'>,
  ): void {
    this.emit('process-event', {
      ...event,
      timestamp: Date.now(),
    } satisfies ProcessSupervisorEvent)
  }
}
