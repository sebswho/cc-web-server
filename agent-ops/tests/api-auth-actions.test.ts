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

describe('Agent Ops API auth + actions', () => {
  it('supports /api/auth/me, refresh rotation and logout', async () => {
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
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'P@ssw0rd!' }),
    })
    expect(loginResp.status).toBe(200)
    const loginBody = (await loginResp.json()) as {
      accessToken: string
      refreshToken: string
    }

    const meResp = await fetch(`${app.baseUrl}/api/auth/me`, {
      headers: {
        authorization: `Bearer ${loginBody.accessToken}`,
      },
    })
    expect(meResp.status).toBe(200)
    const meBody = (await meResp.json()) as { username: string }
    expect(meBody.username).toBe('admin')

    const refreshResp = await fetch(`${app.baseUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken: loginBody.refreshToken }),
    })
    expect(refreshResp.status).toBe(200)
    const refreshed = (await refreshResp.json()) as {
      accessToken: string
      refreshToken: string
    }
    expect(typeof refreshed.accessToken).toBe('string')

    const reused = await fetch(`${app.baseUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken: loginBody.refreshToken }),
    })
    expect(reused.status).toBe(401)

    const logoutResp = await fetch(`${app.baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken: refreshed.refreshToken }),
    })
    expect(logoutResp.status).toBe(200)

    const afterLogout = await fetch(`${app.baseUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken: refreshed.refreshToken }),
    })
    expect(afterLogout.status).toBe(401)
  })

  it('supports process control actions with valid access token', async () => {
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
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'P@ssw0rd!' }),
    })
    const loginBody = (await loginResp.json()) as {
      accessToken: string
    }

    const startResp = await fetch(`${app.baseUrl}/api/processes/demo/actions`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${loginBody.accessToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ action: 'start', command: ['bun', '--version'] }),
    })
    expect(startResp.status).toBe(202)

    const stopResp = await fetch(`${app.baseUrl}/api/processes/demo/actions`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${loginBody.accessToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ action: 'stop' }),
    })
    expect(stopResp.status).toBe(202)
  })

  it('serves basic web monitor UI', async () => {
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

    const resp = await fetch(`${app.baseUrl}/`)
    expect(resp.status).toBe(200)
    const html = await resp.text()
    expect(html).toContain('Agent Ops Monitor')
  })
})
