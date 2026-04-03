import { describe, expect, it } from 'bun:test'
import {
  AuthService,
  InMemoryAuthRepository,
  PermissionDeniedError,
} from '../src/auth/service'

describe('AuthService + RBAC', () => {
  it('authenticates with argon2id password and returns token pair', async () => {
    const repo = new InMemoryAuthRepository()
    const auth = new AuthService({
      repo,
      jwtSecret: 'test-secret',
      accessTokenTtlSec: 120,
      refreshTokenTtlSec: 3600,
    })

    await auth.bootstrapAdmin({
      username: 'admin',
      password: 'P@ssw0rd!',
      displayName: 'Admin',
    })

    const tokens = await auth.login({
      username: 'admin',
      password: 'P@ssw0rd!',
      ip: '127.0.0.1',
      userAgent: 'bun-test',
    })

    expect(tokens).not.toBeNull()
    expect(tokens?.accessToken.length).toBeGreaterThan(20)
    expect(tokens?.refreshToken.length).toBeGreaterThan(20)

    const logs = repo.listAuditLogs()
    expect(logs.some(log => log.action === 'auth.login.success')).toBeTrue()
  })

  it('rotates refresh tokens and rejects reused refresh token', async () => {
    const repo = new InMemoryAuthRepository()
    const auth = new AuthService({
      repo,
      jwtSecret: 'test-secret',
      accessTokenTtlSec: 120,
      refreshTokenTtlSec: 3600,
    })

    await auth.bootstrapAdmin({
      username: 'admin',
      password: 'P@ssw0rd!',
      displayName: 'Admin',
    })

    const login = await auth.login({
      username: 'admin',
      password: 'P@ssw0rd!',
      ip: '127.0.0.1',
      userAgent: 'bun-test',
    })
    if (!login) {
      throw new Error('login failed unexpectedly')
    }

    const rotated = await auth.refresh({
      refreshToken: login.refreshToken,
      ip: '127.0.0.1',
      userAgent: 'bun-test',
    })
    expect(rotated).not.toBeNull()

    const second = await auth.refresh({
      refreshToken: login.refreshToken,
      ip: '127.0.0.1',
      userAgent: 'bun-test',
    })
    expect(second).toBeNull()
  })

  it('enforces fine-grained permissions', async () => {
    const repo = new InMemoryAuthRepository()
    const auth = new AuthService({
      repo,
      jwtSecret: 'test-secret',
      accessTokenTtlSec: 120,
      refreshTokenTtlSec: 3600,
    })

    const userId = await auth.createUserWithRole({
      username: 'viewer',
      password: 'P@ssw0rd!',
      displayName: 'Viewer',
      roleName: 'viewer',
      permissions: ['process.read'],
    })

    await auth.assertPermission(userId, 'process.read')

    await expect(
      auth.assertPermission(userId, 'process.control.stop'),
    ).rejects.toBeInstanceOf(PermissionDeniedError)
  })
})
