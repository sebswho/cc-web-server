import { describe, expect, it } from 'bun:test'
import { EventEmitter } from 'node:events'
import { ProcessSupervisor } from '../src/daemon/processSupervisor'

class MockChild extends EventEmitter {
  public readonly stdout = new EventEmitter()
  public readonly stderr = new EventEmitter()
  public killCalls = 0
  public lastSignal: NodeJS.Signals | null = null

  kill(signal?: NodeJS.Signals): boolean {
    this.killCalls += 1
    this.lastSignal = signal ?? null
    return true
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

describe('ProcessSupervisor', () => {
  it('starts processes and reports running status', async () => {
    const children: MockChild[] = []
    const supervisor = new ProcessSupervisor({
      spawnProcess: () => {
        const child = new MockChild()
        children.push(child)
        return child as never
      },
      backoffMs: [5],
      logBufferSize: 16,
    })

    supervisor.startProcess('worker-1', ['bun', 'run'])

    expect(children).toHaveLength(1)
    expect(supervisor.getProcess('worker-1')?.status).toBe('running')

    await supervisor.shutdown()
  })

  it('restarts crashed process with backoff', async () => {
    const children: MockChild[] = []
    const supervisor = new ProcessSupervisor({
      spawnProcess: () => {
        const child = new MockChild()
        children.push(child)
        return child as never
      },
      backoffMs: [5],
      logBufferSize: 16,
    })

    supervisor.startProcess('worker-1', ['bun', 'run'])
    children[0]?.emit('exit', 1, null)

    await sleep(20)

    expect(children.length).toBeGreaterThanOrEqual(2)
    expect(supervisor.getProcess('worker-1')?.restartCount).toBe(1)

    await supervisor.shutdown()
  })

  it('enforces ring buffer for logs', async () => {
    const child = new MockChild()
    const supervisor = new ProcessSupervisor({
      spawnProcess: () => child as never,
      backoffMs: [5],
      logBufferSize: 3,
    })

    supervisor.startProcess('worker-1', ['bun', 'run'])

    child.stdout.emit('data', 'one\n')
    child.stdout.emit('data', 'two\n')
    child.stdout.emit('data', 'three\n')
    child.stdout.emit('data', 'four\n')

    const logs = supervisor.getProcessLogs('worker-1')
    expect(logs).toHaveLength(3)
    expect(logs[0]?.line).toContain('two')
    expect(logs[2]?.line).toContain('four')

    await supervisor.shutdown()
  })

  it('interrupt sends SIGINT and stop is idempotent', async () => {
    const child = new MockChild()
    const supervisor = new ProcessSupervisor({
      spawnProcess: () => child as never,
      backoffMs: [5],
      logBufferSize: 16,
    })

    supervisor.startProcess('worker-1', ['bun', 'run'])
    supervisor.interruptProcess('worker-1')
    expect(child.lastSignal).toBe('SIGINT')

    supervisor.stopProcess('worker-1')
    supervisor.stopProcess('worker-1')

    expect(child.killCalls).toBe(2)

    await supervisor.shutdown()
  })
})
