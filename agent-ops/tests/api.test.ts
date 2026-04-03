import { afterEach, describe, expect, it } from 'bun:test'
import { createAgentOpsServer } from '../src/api/server'

const closers: Array<() => Promise<void>> = []

afterEach(async () => {
  while (closers.length > 0) {
    const closer = closers.pop()
    if (closer) {
      await closer()
    }
  }
})

describe('Agent Ops API', () => {
  it('supports login + protected process listing', async () => {
    const app = await createAgentOpsServer({
      port: 0,
      host: '127.0.0.1',
      jwtSecret: 'test-secret',
      bootstrapAdmin: {
        username: 'admin',
        password: 'P@ssw0rd!',
        displayName: 'Admin',
      },
    })
    closers.push(app.stop)

    const loginResp = await fetch(`${app.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        username: 'admin',
        password: 'P@ssw0rd!',
      }),
    })

    expect(loginResp.status).toBe(200)
    const loginBody = (await loginResp.json()) as {
      accessToken: string
      refreshToken: string
    }
    expect(typeof loginBody.accessToken).toBe('string')

    const unauthorized = await fetch(`${app.baseUrl}/api/processes`)
    expect(unauthorized.status).toBe(401)

    const authorized = await fetch(`${app.baseUrl}/api/processes`, {
      headers: {
        authorization: `Bearer ${loginBody.accessToken}`,
      },
    })

    expect(authorized.status).toBe(200)
    const payload = (await authorized.json()) as { processes: unknown[] }
    expect(Array.isArray(payload.processes)).toBeTrue()
  })

  it('returns SSE stream for process events', async () => {
    const app = await createAgentOpsServer({
      port: 0,
      host: '127.0.0.1',
      jwtSecret: 'test-secret',
      bootstrapAdmin: {
        username: 'admin',
        password: 'P@ssw0rd!',
        displayName: 'Admin',
      },
    })
    closers.push(app.stop)

    const loginResp = await fetch(`${app.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        username: 'admin',
        password: 'P@ssw0rd!',
      }),
    })
    const loginBody = (await loginResp.json()) as { accessToken: string }

    const sseResp = await fetch(`${app.baseUrl}/api/processes/demo/events`, {
      headers: {
        authorization: `Bearer ${loginBody.accessToken}`,
      },
    })

    expect(sseResp.status).toBe(200)
    expect(sseResp.headers.get('content-type')).toContain('text/event-stream')
  })
})
